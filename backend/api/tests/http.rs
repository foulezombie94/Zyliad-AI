use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use tower::ServiceExt;
use zyliad_api::test_app;

async fn send(request: Request<Body>) -> (StatusCode, axum::http::HeaderMap, Vec<u8>) {
    let response = test_app().oneshot(request).await.expect("router response");
    let status = response.status();
    let headers = response.headers().clone();
    let body = axum::body::to_bytes(response.into_body(), 64 * 1024)
        .await
        .expect("body")
        .to_vec();
    (status, headers, body)
}

async fn get(uri: &str) -> (StatusCode, Vec<u8>) {
    let (status, _, body) = send(
        Request::builder()
            .uri(uri)
            .body(Body::empty())
            .expect("request"),
    )
    .await;
    (status, body)
}

fn assert_plain_text_unauthorized(status: StatusCode, body: &[u8]) {
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(body, "Token manquant.".as_bytes());
}

#[tokio::test]
async fn health_returns_ok() {
    let (status, body) = get("/health").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, b"ok");
}

#[tokio::test]
async fn health_without_origin_returns_ok() {
    let (status, _, body) = send(
        Request::builder()
            .uri("/health")
            .body(Body::empty())
            .expect("request"),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, b"ok");
}

#[tokio::test]
async fn health_with_web_origin_keeps_cors() {
    let (status, headers, body) = send(
        Request::builder()
            .uri("/health")
            .header(header::ORIGIN, "http://localhost:3000")
            .body(Body::empty())
            .expect("request"),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, b"ok");
    assert_eq!(
        headers
            .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
            .and_then(|value| value.to_str().ok()),
        Some("http://localhost:3000")
    );
}

#[tokio::test]
async fn me_without_token_is_unauthorized() {
    let (status, body) = get("/v1/me").await;
    assert_plain_text_unauthorized(status, &body);
}

#[tokio::test]
async fn projects_without_token_is_unauthorized() {
    let (status, _) = get("/v1/projects").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn credits_without_token_is_unauthorized() {
    let (status, body) = get("/v1/credits").await;
    assert_plain_text_unauthorized(status, &body);
}

#[tokio::test]
async fn ask_without_token_is_unauthorized() {
    let (status, _, body) = send(
        Request::builder()
            .method(Method::POST)
            .uri("/v1/ask")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(
                r#"{"messages":[{"role":"user","content":"bonjour"}]}"#,
            ))
            .expect("request"),
    )
    .await;
    assert_plain_text_unauthorized(status, &body);
}

#[tokio::test]
async fn authenticated_routes_without_origin_still_require_bearer() {
    let (status, body) = get("/v1/credits").await;
    assert_plain_text_unauthorized(status, &body);

    let (status, _, body) = send(
        Request::builder()
            .method(Method::POST)
            .uri("/v1/ask")
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(
                r#"{"messages":[{"role":"user","content":"hello"}],"locale":"en"}"#,
            ))
            .expect("request"),
    )
    .await;
    assert_plain_text_unauthorized(status, &body);
}

#[tokio::test]
async fn me_with_empty_bearer_is_unauthorized() {
    let (status, _, _) = send(
        Request::builder()
            .uri("/v1/me")
            .header("authorization", "Bearer ")
            .body(Body::empty())
            .expect("request"),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn credits_rejects_jwt_query_string() {
    let (status, body) = get("/v1/credits?access_token=not-a-session").await;
    assert_plain_text_unauthorized(status, &body);
}

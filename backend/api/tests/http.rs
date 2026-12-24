use axum::body::Body;
use axum::http::{Request, StatusCode};
use tower::ServiceExt;
use zyliad_api::test_app;

async fn send(uri: &str) -> (StatusCode, Vec<u8>) {
    let response = test_app()
        .oneshot(
            Request::builder()
                .uri(uri)
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("router response");
    let status = response.status();
    let body = axum::body::to_bytes(response.into_body(), 64 * 1024)
        .await
        .expect("body")
        .to_vec();
    (status, body)
}

#[tokio::test]
async fn health_returns_ok() {
    let (status, body) = send("/health").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, b"ok");
}

#[tokio::test]
async fn me_without_token_is_unauthorized() {
    let (status, _) = send("/v1/me").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn projects_without_token_is_unauthorized() {
    let (status, _) = send("/v1/projects").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn me_with_empty_bearer_is_unauthorized() {
    let response = test_app()
        .oneshot(
            Request::builder()
                .uri("/v1/me")
                .header("authorization", "Bearer ")
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("router response");
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
}

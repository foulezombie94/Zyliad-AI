use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::extract::{Query, State};
use axum::http::{Request, StatusCode};
use axum::routing::{patch, post};
use axum::{Json, Router};
use serde_json::{json, Value};
use tower::ServiceExt;
use zyliad_api::{app, build_state, test_config};
use zyliad_core::config::Config;

const TEST_WEBHOOK_SECRET: &str = "webhook-test-secret";
const TEST_SERVICE_KEY: &str = "webhook-test-service-key";

#[derive(Clone)]
struct MockDb {
    events: Arc<Mutex<HashMap<(String, String), Value>>>,
    fail_job_update: Arc<AtomicBool>,
    job_updates: Arc<AtomicUsize>,
    has_status_column: Arc<AtomicBool>,
}

impl Default for MockDb {
    fn default() -> Self {
        Self {
            events: Arc::new(Mutex::new(HashMap::new())),
            fail_job_update: Arc::new(AtomicBool::new(false)),
            job_updates: Arc::new(AtomicUsize::new(0)),
            has_status_column: Arc::new(AtomicBool::new(true)),
        }
    }
}

fn webhook_app(config: Config) -> Router {
    app(build_state(config))
}

fn config_with_secret(secret: Option<&str>) -> Config {
    let mut config = test_config();
    config.webhook_secret = secret.map(ToOwned::to_owned);
    config
}

fn config_with_mock(supabase_url: String) -> Config {
    let mut config = config_with_secret(Some(TEST_WEBHOOK_SECRET));
    config.supabase_url = supabase_url;
    config.supabase_secret_key = Some(TEST_SERVICE_KEY.into());
    config
}

async fn send_webhook(router: Router, secret: Option<&str>, body: &str) -> (StatusCode, Vec<u8>) {
    let mut builder = Request::builder()
        .method("POST")
        .uri("/v1/webhooks/kling")
        .header("content-type", "application/json");
    if let Some(secret) = secret {
        builder = builder.header("x-webhook-secret", secret);
    }
    let response = router
        .oneshot(builder.body(Body::from(body.to_string())).expect("request"))
        .await
        .expect("router response");
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), 64 * 1024)
        .await
        .expect("body")
        .to_vec();
    (status, bytes)
}

fn kling_payload(event_id: &str) -> String {
    json!({
        "event_id": event_id,
        "task_id": "task_99",
        "status": "succeeded"
    })
    .to_string()
}

async fn spawn_mock(db: MockDb) -> String {
    let router = Router::new()
        .route(
            "/rest/v1/webhook_events",
            post(mock_insert_event)
                .get(mock_select_event)
                .patch(mock_patch_event),
        )
        .route("/rest/v1/provider_jobs", patch(mock_patch_job))
        .with_state(db);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind mock");
    let addr = listener.local_addr().expect("mock addr");
    tokio::spawn(async move {
        axum::serve(listener, router).await.expect("mock serve");
    });
    format!("http://{addr}")
}

fn query_eq(query: &HashMap<String, String>, key: &str) -> Option<String> {
    query
        .get(key)
        .and_then(|value| value.strip_prefix("eq.").map(ToOwned::to_owned))
}

async fn mock_insert_event(
    State(db): State<MockDb>,
    Json(body): Json<Value>,
) -> (StatusCode, Json<Value>) {
    let provider = body
        .get("provider")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let event_id = body
        .get("event_id")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string();
    let has_status_column = db.has_status_column.load(Ordering::SeqCst);
    if !has_status_column && body.get("status").is_some() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "code": "PGRST204",
                "message": "Could not find the 'status' column of 'webhook_events' in the schema cache"
            })),
        );
    }
    let mut events = db.events.lock().expect("events lock");
    if events.contains_key(&(provider.clone(), event_id.clone())) {
        return (
            StatusCode::CONFLICT,
            Json(json!({ "code": "23505", "message": "duplicate key" })),
        );
    }
    let mut row = json!({
        "provider": provider,
        "event_id": event_id,
        "payload": body.get("payload").cloned().unwrap_or(json!({})),
        "processed_at": Value::Null
    });
    if has_status_column {
        row["status"] = body.get("status").cloned().unwrap_or(json!("processing"));
    }
    events.insert((provider, event_id), row.clone());
    (StatusCode::CREATED, Json(json!([row])))
}

async fn mock_select_event(
    State(db): State<MockDb>,
    Query(query): Query<HashMap<String, String>>,
) -> Json<Value> {
    let provider = query_eq(&query, "provider").unwrap_or_default();
    let event_id = query_eq(&query, "event_id").unwrap_or_default();
    let events = db.events.lock().expect("events lock");
    match events.get(&(provider, event_id)) {
        Some(row) => Json(json!([row])),
        None => Json(json!([])),
    }
}

async fn mock_patch_event(
    State(db): State<MockDb>,
    Query(query): Query<HashMap<String, String>>,
    Json(body): Json<Value>,
) -> (StatusCode, Json<Value>) {
    let has_status_column = db.has_status_column.load(Ordering::SeqCst);
    if !has_status_column && body.get("status").is_some() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "code": "PGRST204",
                "message": "Could not find the 'status' column of 'webhook_events' in the schema cache"
            })),
        );
    }
    let provider = query_eq(&query, "provider").unwrap_or_default();
    let event_id = query_eq(&query, "event_id").unwrap_or_default();
    let mut events = db.events.lock().expect("events lock");
    let Some(row) = events.get_mut(&(provider, event_id)) else {
        return (StatusCode::OK, Json(json!([])));
    };
    if has_status_column {
        if let Some(status) = body.get("status") {
            row["status"] = status.clone();
        }
    }
    if let Some(processed_at) = body.get("processed_at") {
        row["processed_at"] = processed_at.clone();
    }
    (StatusCode::OK, Json(json!([row.clone()])))
}

async fn mock_patch_job(
    State(db): State<MockDb>,
    Json(_body): Json<Value>,
) -> (StatusCode, Json<Value>) {
    db.job_updates.fetch_add(1, Ordering::SeqCst);
    if db.fail_job_update.load(Ordering::SeqCst) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "message": "job update failed" })),
        );
    }
    (StatusCode::OK, Json(json!([{ "ok": true }])))
}

#[tokio::test]
async fn webhook_rejects_when_secret_is_not_configured() {
    let (status, _) = send_webhook(
        webhook_app(config_with_secret(None)),
        Some(TEST_WEBHOOK_SECRET),
        &kling_payload("evt-unconfigured"),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn webhook_rejects_missing_secret_header() {
    let (status, _) = send_webhook(
        webhook_app(config_with_secret(Some(TEST_WEBHOOK_SECRET))),
        None,
        &kling_payload("evt-missing-header"),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn webhook_rejects_wrong_secret() {
    let (status, _) = send_webhook(
        webhook_app(config_with_secret(Some(TEST_WEBHOOK_SECRET))),
        Some("wrong-secret"),
        &kling_payload("evt-wrong-secret"),
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn webhook_rejects_unauthenticated_invalid_json_before_parse() {
    let (status, _) = send_webhook(
        webhook_app(config_with_secret(Some(TEST_WEBHOOK_SECRET))),
        Some("wrong-secret"),
        "{not-json",
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn webhook_rejects_empty_event_id() {
    let (status, _) = send_webhook(
        webhook_app(config_with_secret(Some(TEST_WEBHOOK_SECRET))),
        Some(TEST_WEBHOOK_SECRET),
        &json!({ "event_id": "  ", "task_id": "task_99" }).to_string(),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn webhook_retry_reapplies_failed_job_update_then_ignores_processed_duplicate() {
    let db = MockDb::default();
    db.fail_job_update.store(true, Ordering::SeqCst);
    let supabase_url = spawn_mock(db.clone()).await;
    let payload = kling_payload("evt-retry-1");

    let (first_status, _) = send_webhook(
        webhook_app(config_with_mock(supabase_url.clone())),
        Some(TEST_WEBHOOK_SECRET),
        &payload,
    )
    .await;
    assert_eq!(first_status, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(db.job_updates.load(Ordering::SeqCst), 1);
    {
        let events = db.events.lock().expect("events lock");
        let row = events
            .get(&("kling".into(), "evt-retry-1".into()))
            .expect("persisted event");
        assert_eq!(row["status"], "processing");
        assert!(row["processed_at"].is_null());
    }

    db.fail_job_update.store(false, Ordering::SeqCst);
    let (retry_status, retry_body) = send_webhook(
        webhook_app(config_with_mock(supabase_url.clone())),
        Some(TEST_WEBHOOK_SECRET),
        &payload,
    )
    .await;
    assert_eq!(retry_status, StatusCode::OK);
    let retry_json: Value = serde_json::from_slice(&retry_body).expect("retry json");
    assert_eq!(retry_json["ok"], true);
    assert_eq!(retry_json["duplicate"], Value::Null);
    assert_eq!(db.job_updates.load(Ordering::SeqCst), 2);
    {
        let events = db.events.lock().expect("events lock");
        let row = events
            .get(&("kling".into(), "evt-retry-1".into()))
            .expect("processed event");
        assert_eq!(row["status"], "processed");
        assert!(!row["processed_at"].is_null());
    }

    let (dup_status, dup_body) = send_webhook(
        webhook_app(config_with_mock(supabase_url)),
        Some(TEST_WEBHOOK_SECRET),
        &payload,
    )
    .await;
    assert_eq!(dup_status, StatusCode::OK);
    let dup_json: Value = serde_json::from_slice(&dup_body).expect("dup json");
    assert_eq!(dup_json["duplicate"], true);
    assert_eq!(db.job_updates.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn webhook_live_schema_without_status_retries_failed_job_update() {
    let db = MockDb::default();
    db.has_status_column.store(false, Ordering::SeqCst);
    db.fail_job_update.store(true, Ordering::SeqCst);
    let supabase_url = spawn_mock(db.clone()).await;
    let payload = kling_payload("evt-live-schema-1");

    let (first_status, _) = send_webhook(
        webhook_app(config_with_mock(supabase_url.clone())),
        Some(TEST_WEBHOOK_SECRET),
        &payload,
    )
    .await;
    assert_eq!(first_status, StatusCode::INTERNAL_SERVER_ERROR);
    assert_eq!(db.job_updates.load(Ordering::SeqCst), 1);
    {
        let events = db.events.lock().expect("events lock");
        let row = events
            .get(&("kling".into(), "evt-live-schema-1".into()))
            .expect("persisted event");
        assert!(row.get("status").is_none());
        assert!(row["processed_at"].is_null());
    }

    db.fail_job_update.store(false, Ordering::SeqCst);
    let (retry_status, retry_body) = send_webhook(
        webhook_app(config_with_mock(supabase_url.clone())),
        Some(TEST_WEBHOOK_SECRET),
        &payload,
    )
    .await;
    assert_eq!(retry_status, StatusCode::OK);
    let retry_json: Value = serde_json::from_slice(&retry_body).expect("retry json");
    assert_eq!(retry_json["ok"], true);
    assert_eq!(retry_json["duplicate"], Value::Null);
    assert_eq!(db.job_updates.load(Ordering::SeqCst), 2);
    {
        let events = db.events.lock().expect("events lock");
        let row = events
            .get(&("kling".into(), "evt-live-schema-1".into()))
            .expect("processed event");
        assert!(row.get("status").is_none());
        assert!(!row["processed_at"].is_null());
    }

    let (dup_status, dup_body) = send_webhook(
        webhook_app(config_with_mock(supabase_url)),
        Some(TEST_WEBHOOK_SECRET),
        &payload,
    )
    .await;
    assert_eq!(dup_status, StatusCode::OK);
    let dup_json: Value = serde_json::from_slice(&dup_body).expect("dup json");
    assert_eq!(dup_json["duplicate"], true);
    assert_eq!(db.job_updates.load(Ordering::SeqCst), 2);
}

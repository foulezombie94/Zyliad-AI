use crate::config::Config;
use crate::error::{AppError, AppResult};
use crate::models::AuthUser;
use reqwest::{Client, Method, StatusCode};
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use uuid::Uuid;

#[derive(Clone)]
pub struct Supabase {
    http: Client,
    url: String,
    publishable_key: String,
    secret_key: Option<String>,
}

impl Supabase {
    pub fn new(config: &Config) -> Self {
        Self {
            http: Client::new(),
            url: config.supabase_url.trim_end_matches('/').to_string(),
            publishable_key: config.supabase_publishable_key.clone(),
            secret_key: config.supabase_secret_key.clone(),
        }
    }

    pub async fn user_from_token(&self, token: &str) -> AppResult<AuthUser> {
        let response = self
            .http
            .get(format!("{}/auth/v1/user", self.url))
            .header("apikey", &self.publishable_key)
            .header("Authorization", format!("Bearer {token}"))
            .send()
            .await
            .map_err(|_| AppError::Unauthorized("Session invalide.".into()))?;

        if !response.status().is_success() {
            return Err(AppError::Unauthorized("Session invalide.".into()));
        }

        let value: Value = response
            .json()
            .await
            .map_err(|_| AppError::Unauthorized("Session invalide.".into()))?;
        if value.get("is_anonymous").and_then(Value::as_bool) == Some(true) {
            return Err(AppError::Unauthorized("Session invalide.".into()));
        }
        let id = value
            .get("id")
            .and_then(Value::as_str)
            .ok_or_else(|| AppError::Unauthorized("Utilisateur introuvable.".into()))?;
        Ok(AuthUser {
            id: Uuid::parse_str(id)
                .map_err(|_| AppError::Unauthorized("Session invalide.".into()))?,
            email: value
                .get("email")
                .and_then(Value::as_str)
                .map(ToOwned::to_owned),
        })
    }

    pub async fn select<T: DeserializeOwned>(
        &self,
        token: &str,
        table: &str,
        query: &str,
    ) -> AppResult<Vec<T>> {
        self.request(token, Method::GET, table, query, None).await
    }

    pub async fn insert<T: DeserializeOwned>(
        &self,
        token: &str,
        table: &str,
        body: Value,
    ) -> AppResult<Vec<T>> {
        self.request(token, Method::POST, table, "", Some(body))
            .await
    }

    pub async fn update<T: DeserializeOwned>(
        &self,
        token: &str,
        table: &str,
        query: &str,
        body: Value,
    ) -> AppResult<Vec<T>> {
        self.request(token, Method::PATCH, table, query, Some(body))
            .await
    }

    pub async fn delete<T: DeserializeOwned>(
        &self,
        token: &str,
        table: &str,
        query: &str,
    ) -> AppResult<Vec<T>> {
        self.request(token, Method::DELETE, table, query, None)
            .await
    }

    pub async fn rpc<T: DeserializeOwned>(
        &self,
        token: &str,
        function: &str,
        body: Value,
    ) -> AppResult<T> {
        let response = self
            .http
            .post(format!("{}/rest/v1/rpc/{function}", self.url))
            .header("apikey", self.api_key(token))
            .header("Authorization", format!("Bearer {token}"))
            .header("Prefer", "return=representation")
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::Other(e.into()))?;
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| AppError::Other(e.into()))?;
        if !status.is_success() {
            return Err(map_upstream_error(status, &text, "rpc"));
        }
        serde_json::from_str(&text).map_err(|e| {
            tracing::error!(error = %e, "supabase rpc response parse failed");
            AppError::Other(anyhow::anyhow!("Supabase response invalid."))
        })
    }

    pub fn url(&self) -> &str {
        &self.url
    }

    pub fn publishable_key(&self) -> &str {
        &self.publishable_key
    }

    async fn request<T: DeserializeOwned>(
        &self,
        token: &str,
        method: Method,
        table: &str,
        query: &str,
        body: Option<Value>,
    ) -> AppResult<Vec<T>> {
        let url = if query.is_empty() {
            format!("{}/rest/v1/{table}", self.url)
        } else {
            format!("{}/rest/v1/{table}?{query}", self.url)
        };

        let mut req = self
            .http
            .request(method, url)
            .header("apikey", self.api_key(token))
            .header("Authorization", format!("Bearer {token}"))
            .header("Prefer", "return=representation");

        if let Some(body) = body {
            req = req.json(&body);
        }

        let response = req.send().await.map_err(|e| AppError::Other(e.into()))?;
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|e| AppError::Other(e.into()))?;
        if !status.is_success() {
            return Err(map_upstream_error(status, &text, table));
        }
        if text.trim().is_empty() {
            return Ok(Vec::new());
        }
        serde_json::from_str(&text).map_err(|e| {
            tracing::error!(error = %e, table, "supabase response parse failed");
            AppError::Other(anyhow::anyhow!("Supabase response invalid."))
        })
    }

    fn api_key<'a>(&'a self, token: &'a str) -> &'a str {
        if self.secret_key.as_deref() == Some(token) {
            self.secret_key.as_deref().unwrap_or(&self.publishable_key)
        } else {
            &self.publishable_key
        }
    }

    pub fn service_token(&self) -> Option<&str> {
        self.secret_key.as_deref()
    }
}

pub fn eq(column: &str, value: impl ToString) -> String {
    format!("{column}=eq.{}", percent_encode(&value.to_string()))
}

pub fn order_desc(column: &str) -> String {
    format!("order={column}.desc")
}

pub fn select_all() -> &'static str {
    "select=*"
}

pub fn patch_status(status: &str, step: &str, completed: i32, total: i32) -> Value {
    json!({
        "status": status,
        "current_step": step,
        "progress_completed": completed,
        "progress_total": total,
        "updated_at": chrono::Utc::now(),
    })
}

fn percent_encode(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for &byte in value.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(byte as char);
            }
            _ => {
                encoded.push('%');
                encoded.push(hex_digit(byte >> 4));
                encoded.push(hex_digit(byte & 0x0f));
            }
        }
    }
    encoded
}

fn hex_digit(nibble: u8) -> char {
    match nibble {
        0..=9 => (b'0' + nibble) as char,
        _ => (b'A' + (nibble - 10)) as char,
    }
}

fn map_upstream_error(status: StatusCode, body: &str, context: &str) -> AppError {
    tracing::error!(
        status = status.as_u16(),
        context,
        body,
        "supabase upstream request failed"
    );
    if is_unique_violation(status, body) {
        AppError::Conflict("Conflict.".into())
    } else if is_missing_resource(status, body) {
        AppError::NotFound("Not found.".into())
    } else {
        AppError::BadRequest("Supabase request failed.".into())
    }
}

fn is_unique_violation(status: StatusCode, body: &str) -> bool {
    status.as_u16() == 409
        || body.contains("23505")
        || body.contains("duplicate key")
        || body.contains("duplicate")
}

fn is_missing_resource(status: StatusCode, body: &str) -> bool {
    status.as_u16() == 404
        || body.contains("PGRST202")
        || body.contains("PGRST205")
        || body.contains("Could not find the function")
        || body.contains("Could not find the table")
}

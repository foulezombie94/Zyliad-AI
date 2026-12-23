use std::time::Duration;

use super::errors::ProviderError;

pub async fn with_retry<T, F, Fut>(mut op: F) -> Result<T, ProviderError>
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = Result<T, ProviderError>>,
{
    let mut last = None;
    for attempt in 0..3 {
        match op().await {
            Ok(value) => return Ok(value),
            Err(err) => {
                last = Some(err);
                tokio::time::sleep(Duration::from_millis(250 * (attempt + 1) as u64)).await;
            }
        }
    }
    Err(last.unwrap_or(ProviderError::Unavailable("retry exhausted".into())))
}

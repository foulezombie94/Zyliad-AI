use std::path::Path;

use axum::body::Body;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use zyliad_core::error::AppError;

use crate::routes::ApiError;

const CHUNK: usize = 64 * 1024;

pub async fn stream_file(
    path: &Path,
    mime: &str,
    headers: &HeaderMap,
) -> Result<Response, ApiError> {
    let meta = tokio::fs::metadata(path)
        .await
        .map_err(|e| AppError::NotFound(e.to_string()))?;
    if !meta.is_file() {
        return Err(AppError::NotFound("Fichier introuvable.".into()).into());
    }
    let total = meta.len();
    let range = parse_range(
        headers.get(header::RANGE).and_then(|v| v.to_str().ok()),
        total,
    );

    match range {
        ByteRange::Unsatisfiable => Ok(Response::builder()
            .status(StatusCode::RANGE_NOT_SATISFIABLE)
            .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
            .header(header::ACCEPT_RANGES, "bytes")
            .header(header::CONTENT_RANGE, format!("bytes */{total}"))
            .header(header::CONTENT_LENGTH, "0")
            .body(Body::empty())
            .map_err(|e| ApiError::from(AppError::Other(e.into())))?),
        ByteRange::Full => stream_span(path, mime, 0, total.saturating_sub(1), total, false).await,
        ByteRange::Partial { start, end } => stream_span(path, mime, start, end, total, true).await,
    }
}

async fn stream_span(
    path: &Path,
    mime: &str,
    start: u64,
    end: u64,
    total: u64,
    partial: bool,
) -> Result<Response, ApiError> {
    let mut file = tokio::fs::File::open(path)
        .await
        .map_err(|e| AppError::NotFound(e.to_string()))?;
    if start > 0 {
        file.seek(std::io::SeekFrom::Start(start))
            .await
            .map_err(|e| AppError::Other(e.into()))?;
    }
    let length = if total == 0 {
        0
    } else {
        end.saturating_sub(start).saturating_add(1)
    };
    let stream = futures::stream::unfold((file, length), |(mut file, mut left)| async move {
        if left == 0 {
            return None;
        }
        let mut buf = vec![0u8; CHUNK.min(left as usize)];
        match file.read(&mut buf).await {
            Ok(0) => None,
            Ok(n) => {
                buf.truncate(n);
                left = left.saturating_sub(n as u64);
                Some((Ok::<_, std::io::Error>(buf), (file, left)))
            }
            Err(err) => Some((Err(err), (file, 0))),
        }
    });

    let mut builder = Response::builder()
        .header(header::CONTENT_TYPE, mime)
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, length.to_string())
        .header(header::CACHE_CONTROL, "private, no-store");
    if partial {
        builder = builder.status(StatusCode::PARTIAL_CONTENT).header(
            header::CONTENT_RANGE,
            format!("bytes {start}-{end}/{total}"),
        );
    }
    builder
        .body(Body::from_stream(stream))
        .map_err(|e| ApiError::from(AppError::Other(e.into())))
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ByteRange {
    Full,
    Partial { start: u64, end: u64 },
    Unsatisfiable,
}

pub fn parse_range(header: Option<&str>, total: u64) -> ByteRange {
    let Some(raw) = header else {
        return ByteRange::Full;
    };
    let Some(spec) = raw.strip_prefix("bytes=") else {
        return ByteRange::Full;
    };
    if spec.contains(',') {
        return ByteRange::Full;
    }
    let mut parts = spec.splitn(2, '-');
    let start_raw = parts.next().unwrap_or("").trim();
    let end_raw = parts.next().unwrap_or("").trim();

    if start_raw.is_empty() {
        let Ok(suffix) = end_raw.parse::<u64>() else {
            return ByteRange::Full;
        };
        if suffix == 0 || total == 0 {
            return ByteRange::Unsatisfiable;
        }
        let start = total.saturating_sub(suffix);
        return ByteRange::Partial {
            start,
            end: total - 1,
        };
    }

    let Ok(start) = start_raw.parse::<u64>() else {
        return ByteRange::Full;
    };
    if total == 0 || start >= total {
        return ByteRange::Unsatisfiable;
    }
    let end = if end_raw.is_empty() {
        total - 1
    } else {
        match end_raw.parse::<u64>() {
            Ok(value) => value.min(total - 1),
            Err(_) => return ByteRange::Full,
        }
    };
    if start > end {
        return ByteRange::Unsatisfiable;
    }
    ByteRange::Partial { start, end }
}

#[cfg(test)]
mod tests {
    use super::{parse_range, ByteRange};

    #[test]
    fn parses_video_ranges() {
        assert_eq!(parse_range(None, 1000), ByteRange::Full);
        assert_eq!(
            parse_range(Some("bytes=0-1000000"), 5_000_000),
            ByteRange::Partial {
                start: 0,
                end: 1_000_000
            }
        );
        assert_eq!(
            parse_range(Some("bytes=1000001-"), 5_000_000),
            ByteRange::Partial {
                start: 1_000_001,
                end: 4_999_999
            }
        );
        assert_eq!(
            parse_range(Some("bytes=-500"), 1000),
            ByteRange::Partial {
                start: 500,
                end: 999
            }
        );
        assert_eq!(
            parse_range(Some("bytes=5000-6000"), 1000),
            ByteRange::Unsatisfiable
        );
    }

    #[tokio::test]
    async fn streams_only_requested_range() {
        let path = std::env::temp_dir().join("zyliad-range-test.bin");
        let payload: Vec<u8> = (0..200_000).map(|i| (i % 251) as u8).collect();
        tokio::fs::write(&path, &payload).await.unwrap();

        let mut headers = axum::http::HeaderMap::new();
        headers.insert(
            axum::http::header::RANGE,
            "bytes=1000-1999".parse().unwrap(),
        );
        let response = super::stream_file(&path, "video/mp4", &headers)
            .await
            .unwrap_or_else(|_| panic!("range stream failed"));
        assert_eq!(response.status(), axum::http::StatusCode::PARTIAL_CONTENT);
        assert_eq!(
            response
                .headers()
                .get(axum::http::header::CONTENT_TYPE)
                .unwrap(),
            "video/mp4"
        );
        assert_eq!(
            response
                .headers()
                .get(axum::http::header::X_CONTENT_TYPE_OPTIONS)
                .unwrap(),
            "nosniff"
        );
        assert_eq!(
            response
                .headers()
                .get(axum::http::header::ACCEPT_RANGES)
                .unwrap(),
            "bytes"
        );
        assert_eq!(
            response
                .headers()
                .get(axum::http::header::CONTENT_LENGTH)
                .unwrap(),
            "1000"
        );
        assert_eq!(
            response
                .headers()
                .get(axum::http::header::CONTENT_RANGE)
                .unwrap(),
            "bytes 1000-1999/200000"
        );
        let body = axum::body::to_bytes(response.into_body(), 2000)
            .await
            .unwrap();
        assert_eq!(&body[..], &payload[1000..2000]);

        let mut bad = axum::http::HeaderMap::new();
        bad.insert(
            axum::http::header::RANGE,
            "bytes=500000-500100".parse().unwrap(),
        );
        let rejected = super::stream_file(&path, "video/mp4", &bad)
            .await
            .unwrap_or_else(|_| panic!("unsatisfiable range failed"));
        assert_eq!(
            rejected.status(),
            axum::http::StatusCode::RANGE_NOT_SATISFIABLE
        );
        let _ = tokio::fs::remove_file(&path).await;
    }
}

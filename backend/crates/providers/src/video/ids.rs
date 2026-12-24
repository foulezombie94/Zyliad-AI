/// Path metacharacters that must never appear in a provider job id used in a URL.
fn has_path_metacharacters(id: &str) -> bool {
    id.is_empty()
        || id.contains("..")
        || id.chars().any(|c| {
            matches!(
                c,
                '?' | '#'
                    | '\\'
                    | '%'
                    | '@'
                    | ':'
                    | ' '
                    | '\t'
                    | '\n'
                    | '\r'
                    | '"'
                    | '\''
                    | '<'
                    | '>'
            ) || c.is_control()
        })
}

fn is_safe_segment(segment: &str) -> bool {
    !segment.is_empty()
        && segment.len() <= 128
        && !segment.contains("..")
        && !segment.contains('/')
        && segment
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// Veo/Gemini long-running operation names: `operations/{id}` or
/// `models/{model}/operations/{id}`. Extra slashes and path metacharacters are rejected.
pub fn is_veo_operation_name(name: &str) -> bool {
    if name.len() > 256 || has_path_metacharacters(name) {
        return false;
    }
    if let Some(rest) = name.strip_prefix("operations/") {
        return is_safe_segment(rest);
    }
    let Some(rest) = name.strip_prefix("models/") else {
        return false;
    };
    let mut parts = rest.split('/');
    let Some(model) = parts.next() else {
        return false;
    };
    let Some(ops) = parts.next() else {
        return false;
    };
    let Some(operation) = parts.next() else {
        return false;
    };
    parts.next().is_none()
        && ops == "operations"
        && is_safe_segment(model)
        && is_safe_segment(operation)
}

/// Kling task ids are a restricted alphabet with no path separators.
pub fn is_kling_task_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && !has_path_metacharacters(id)
        && !id.contains('/')
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
}

fn is_local_job_id(id: &str) -> bool {
    id.strip_prefix("local-")
        .map(|n| !n.is_empty() && n.len() <= 16 && n.chars().all(|c| c.is_ascii_digit()))
        .unwrap_or(false)
}

fn provider_family(provider: &str) -> Option<&'static str> {
    let provider = provider.trim().to_ascii_lowercase();
    if provider == "kling" || provider.starts_with("kling") {
        Some("kling")
    } else if provider == "veo" || provider.starts_with("veo") || provider == "gemini" {
        Some("veo")
    } else if provider == "local" {
        Some("local")
    } else {
        None
    }
}

/// True when `id` looks like a server-issued id. Known provider labels are
/// matched to that provider's alphabet; other labels still require a known
/// server-issued shape so path metacharacters never reach the poll URL.
pub fn is_server_issued_job_id(provider: &str, id: &str) -> bool {
    match provider_family(provider) {
        Some("veo") => is_veo_operation_name(id),
        Some("kling") => is_kling_task_id(id),
        Some("local") => is_local_job_id(id),
        _ => is_veo_operation_name(id) || is_kling_task_id(id) || is_local_job_id(id),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn veo_accepts_strict_operation_names() {
        assert!(is_veo_operation_name("operations/abc123"));
        assert!(is_veo_operation_name(
            "models/veo-3.0-generate-preview/operations/op_01"
        ));
    }

    #[test]
    fn veo_rejects_path_injection() {
        assert!(!is_veo_operation_name("operations/abc/../secret"));
        assert!(!is_veo_operation_name("operations/abc?key=1"));
        assert!(!is_veo_operation_name("operations/abc#frag"));
        assert!(!is_veo_operation_name("models/veo/operations/x/extra"));
        assert!(!is_veo_operation_name("/operations/abc"));
        assert!(!is_veo_operation_name("operations/"));
        assert!(!is_veo_operation_name("https://evil.example/operations/x"));
    }

    #[test]
    fn kling_accepts_task_alphabet_only() {
        assert!(is_kling_task_id("CjN0abc_12-3"));
        assert!(!is_kling_task_id("abc/def"));
        assert!(!is_kling_task_id("abc?x=1"));
        assert!(!is_kling_task_id("abc#x"));
        assert!(!is_kling_task_id(".."));
        assert!(!is_kling_task_id("abc/../x"));
        assert!(!is_kling_task_id(""));
    }

    #[test]
    fn server_issued_ids_are_provider_specific() {
        assert!(is_server_issued_job_id("veo", "operations/abc123"));
        assert!(!is_server_issued_job_id("veo", "CjN0abc"));
        assert!(is_server_issued_job_id("kling", "task_99"));
        assert!(!is_server_issued_job_id("kling", "operations/abc123"));
        assert!(is_server_issued_job_id("local", "local-12"));
        assert!(is_server_issued_job_id("unknown", "local-12"));
        assert!(is_server_issued_job_id("veo-31-fast", "operations/abc123"));
        assert!(!is_server_issued_job_id("veo-31-fast", "task_99"));
        assert!(!is_server_issued_job_id("kling", "../etc/passwd"));
        assert!(!is_server_issued_job_id("unknown", "../etc/passwd"));
        assert!(!is_server_issued_job_id("veo", "operations/abc?key=1"));
    }
}

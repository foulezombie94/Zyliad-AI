/// Strip URL query strings from provider error text so secrets that still
/// appear as query parameters are not logged or returned to callers.
pub fn redact_query_strings(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(idx) = find_url_start(rest) {
        out.push_str(&rest[..idx]);
        rest = &rest[idx..];
        let url_end = rest
            .find(|c: char| c.is_whitespace() || matches!(c, ')' | '"' | '\'' | '>' | ',' | ';'))
            .unwrap_or(rest.len());
        let url = &rest[..url_end];
        if let Some(q) = url.find('?') {
            out.push_str(&url[..q]);
            out.push_str("?[redacted]");
        } else {
            out.push_str(url);
        }
        rest = &rest[url_end..];
    }
    out.push_str(rest);
    out
}

fn find_url_start(s: &str) -> Option<usize> {
    match (s.find("http://"), s.find("https://")) {
        (Some(a), Some(b)) => Some(a.min(b)),
        (Some(a), None) => Some(a),
        (None, Some(b)) => Some(b),
        (None, None) => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redacts_query_on_https_url() {
        let raw = "error sending request for url (https://generativelanguage.googleapis.com/v1beta/models/x:generateContent?key=super-secret)";
        let redacted = redact_query_strings(raw);
        assert!(!redacted.contains("super-secret"));
        assert!(!redacted.contains("key="));
        assert!(redacted.contains("?[redacted]"));
        assert!(redacted
            .contains("https://generativelanguage.googleapis.com/v1beta/models/x:generateContent"));
    }

    #[test]
    fn leaves_urls_without_query_unchanged() {
        let raw = "provider http error: https://api.klingai.com/v1/videos/text2video/abc";
        assert_eq!(redact_query_strings(raw), raw);
    }
}

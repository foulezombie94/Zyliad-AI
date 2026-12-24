#[derive(Clone, Debug)]
pub enum AuthMode {
    Bearer(String),
    Header {
        name: String,
        value: String,
    },
    #[allow(dead_code)]
    Query {
        name: String,
        value: String,
    },
}

impl AuthMode {
    pub fn apply(&self, builder: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        match self {
            Self::Bearer(token) => builder.bearer_auth(token),
            Self::Header { name, value } => builder.header(name, value),
            Self::Query { name, value } => builder.query(&[(name, value)]),
        }
    }
}

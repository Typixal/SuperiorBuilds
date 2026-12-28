//! Answers every request of the site, and has its pictures.
use crate::builder::{api, catalog::Catalog, code::from_base64};
use serde_json::{json, Value};

/// More than a browser keeps for one site.
const BODY_LIMIT: usize = 12_000_000;
const CODEX: &str = include_str!("../content/codex/classes.json");

/// The status, and JSON as the body.
pub struct Response {
    pub status: u16,
    pub body: Vec<u8>,
}

/// Answers any request. Only the builder takes anything but GET.
pub fn handle(method: &str, path: &str, body: &[u8]) -> Response {
    let (status, answer) = match (method, path.strip_prefix("/api/builder/")) {
        ("GET", Some(path)) => api::get(path),
        ("GET", None) if path == "/api/classes" => (200, classes()),
        ("GET", None) => (404, json!({"error": "Not found"})),
        ("POST", Some(_)) if body.len() > BODY_LIMIT => (413, json!({"error": "That is too large."})),
        ("POST", Some(path)) => api::post(path, body),
        _ => (405, json!({"error": "Not allowed"})),
    };
    Response { status, body: serde_json::to_vec(&answer).expect("plain data") }
}

/// The classes with their colours.
fn classes() -> Value {
    let all: Vec<Value> = serde_json::from_str(CODEX).expect("embedded class data");
    all.iter()
        .filter(|c| c["k"] == "c")
        .map(|c| json!({"id": c["id"], "name": c["n"], "role": c["role"], "color": c["col"]}))
        .collect()
}

/// Item and skill pictures, by number. They are kept as base64 text in the guide data,
/// and the site serves them as files.
pub fn pictures() -> Vec<Vec<u8>> {
    (0..).map_while(|n| Catalog::get().icon(n)).map(|text| {
        let url_safe: String = text.trim_end_matches('=').chars().map(|c| match c {
            '+' => '-',
            '/' => '_',
            c => c,
        }).collect();
        from_base64(&url_safe).expect("embedded picture")
    }).collect()
}

//! Writes the numbers of every ready-made build: `cargo run --release --example reference > tests/reference.json`.
use serde_json::{json, Value};
use superior_builds::app::App;

fn main() {
    let a = App::new();
    let ask = |method: &str, url: &str, body: &Value| -> Value {
        let r = a.handle(method, &format!("/api/builder/{url}"), body.to_string().as_bytes());
        assert_eq!(r.status, 200, "{url}");
        serde_json::from_slice(&r.body).unwrap()
    };
    let starters = ask("GET", "catalog", &Value::Null)["starters"].as_array().unwrap().iter().map(|s| format!("start/{}", s["class"].as_str().unwrap())).collect::<Vec<_>>();
    let combos = (0..ask("GET", "combos", &Value::Null).as_array().unwrap().len()).map(|n| format!("combos/{n}"));
    let mut out = Vec::new();
    for url in starters.into_iter().chain(combos) {
        let b = ask("GET", &url, &Value::Null);
        let r = &ask("POST", "evaluate", &b)["report"];
        let parts: Vec<Value> = r["parts"].as_array().unwrap().iter().map(|p| json!([p["name"], p["dps"]])).collect();
        out.push(json!({"url": url, "name": b["name"], "code": ask("POST", "export", &b)["code"], "dps": r["dps"], "burst": r["burst"], "parts": parts}));
    }
    println!("[\n{}\n]", out.iter().map(Value::to_string).collect::<Vec<_>>().join(",\n"));
}

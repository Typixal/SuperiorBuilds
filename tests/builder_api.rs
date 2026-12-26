use serde_json::{json, Value};
use superior_builds::app::App;

fn send(a: &App, method: &str, url: &str, body: &Value) -> (u16, Value) {
    let r = a.handle(method, url, body.to_string().as_bytes());
    (r.status, serde_json::from_slice(&r.body).unwrap_or(Value::Null))
}
fn get(a: &App, url: &str) -> Value {
    let (status, v) = send(a, "GET", url, &Value::Null);
    assert_eq!(status, 200, "{url}");
    v
}
fn post(a: &App, url: &str, body: Value) -> Value {
    let (status, v) = send(a, "POST", url, &body);
    assert_eq!(status, 200, "{url} {v}");
    v
}

#[test]
fn the_catalog_has_what_the_page_needs() {
    let v = get(&App::new(), "/api/builder/catalog");
    for k in ["items", "spells", "classes", "parts", "materials", "affixes", "gems", "enchants", "passives", "small", "elixirs", "targets", "rarities", "attributes"] {
        assert!(!v[k].as_array().is_some_and(Vec::is_empty) && !v[k].is_null(), "{k}");
    }
}
#[test]
fn the_catalog_says_how_to_write_and_choose() {
    let v = get(&App::new(), "/api/builder/catalog");
    let item = v["items"].as_array().unwrap().iter().find(|i| i["id"] == "eternal_starlight:thermal_springstone_helmet").unwrap();
    assert_eq!(item["stats"][0]["text"], "+24% Fire resistance");
    let elixir = &v["elixirs"][0];
    assert!(elixir["name"].is_string());
    let class = v["classes"].as_array().unwrap().iter().find(|c| c["id"] == "berserker").unwrap();
    let skill = class["skills"].as_array().unwrap().iter().find(|s| s["name"] == "Jörmungandr").unwrap();
    assert_eq!(skill["options"], json!([[1, ["Heimdall", "Týr"]]]));
    assert!(v["weapons"].as_array().unwrap().iter().any(|w| w["name"] == "Katana" && w["part"]["id"].is_string() && w["group"] == "Swords" && w["hands"] == 2));
}
#[test]
fn every_picture_is_a_png_file() {
    let all = superior_builds::app::pictures();
    assert!(all.len() > 3546, "{}", all.len());
    assert!(all.iter().all(|p| p.starts_with(b"\x89PNG")));
}
#[test]
fn a_build_can_be_started_and_worked_out() {
    let a = App::new();
    assert_eq!(get(&a, "/api/builder/new")["name"], "New build");
    let b = get(&a, "/api/builder/start/kensei");
    let v = post(&a, "/api/builder/evaluate", b);
    assert!(v["report"]["dps"].as_f64().unwrap() > 10.0);
    assert!(v["warnings"].is_array() && v["analysis"]["ratings"].is_array() && v["cost"]["total"].is_u64());
    assert_eq!(a.serve("/api/builder/start/nobody").status, 404);
}
#[test]
fn choices_are_ranked_by_damage_gained() {
    let a = App::new();
    let b = get(&a, "/api/builder/start/kensei");
    let rank = |place: Value| post(&a, "/api/builder/rank", json!({"build": b, "place": place}));
    let ring = b["curios"].as_array().unwrap().iter().position(|c| c["slot"] == "ring");
    let rings = rank(json!({"kind": "curio", "n": ring}));
    let list = rings["gains"].as_object().unwrap();
    assert!(list.len() > 1000 || list.len() > 20);
    assert!(list.values().any(|g| g.as_f64().unwrap() != 0.0));
    let weapons = rank(json!({"kind": "weapon"}));
    let katana = |v: &Value| v["gains"]["modular:blade_katana"].as_f64().unwrap();
    let gold = rank(json!({"kind": "modular", "on": "weapon", "material": "gold"}));
    let diamond = rank(json!({"kind": "modular", "on": "weapon", "material": "diamond"}));
    assert!(weapons["gains"]["modular:blade_katana"].is_null() && katana(&gold) != katana(&diamond));
    let whole = rank(json!({"kind": "material", "on": "weapon", "whole": true}));
    let handle = rank(json!({"kind": "material", "on": "weapon", "path": []}));
    assert_ne!(whole["gains"]["netherite"], handle["gains"]["netherite"]);
    let gems = rank(json!({"kind": "gem", "on": "weapon", "rarity": "mythic"}));
    assert!(gems["gains"]["apotheosis:core/ballast"].is_number());
    for kind in ["weapon", "offhand", "armor", "affix", "spell", "passive", "material"] {
        let v = rank(json!({"kind": kind, "on": "weapon", "n": 0, "rarity": "rare", "path": []}));
        assert!(!v["gains"].as_object().unwrap().is_empty(), "{kind}");
    }
}
#[test]
fn saved_builds_are_summed_up_for_the_list() {
    let a = App::new();
    let mut b = get(&a, "/api/builder/start/monk");
    b["id"] = json!("x1");
    let v = post(&a, "/api/builder/summary", json!({"builds": [b.clone(), get(&a, "/api/builder/new")]}));
    let rows = v["builds"].as_array().unwrap();
    assert_eq!(rows.len(), 2);
    assert_eq!((&rows[0]["id"], &rows[0]["name"], &rows[0]["target"]), (&b["id"], &b["name"], &b["target"]["name"]));
    assert_eq!(rows[0]["classes"][0], "monk");
    let dps = post(&a, "/api/builder/evaluate", b)["report"]["dps"].as_f64().unwrap();
    assert!((rows[0]["dps"].as_f64().unwrap() - dps).abs() < 1e-6 * dps);
}
#[test]
fn unreadable_builds_do_not_hide_the_others() {
    let a = App::new();
    let old = json!({"id": "a", "name": "Old", "classes": [{"id": "monk"}]});
    let all = json!({"builds": [{"id": "bad", "classes": 5}, old, 7, {"id": "none"}]});
    let v = post(&a, "/api/builder/summary", all.clone());
    let rows = v["builds"].as_array().unwrap();
    assert_eq!((&rows[0]["id"], &rows[0]["damaged"]), (&json!("bad"), &json!(true)));
    assert_eq!((&rows[1]["name"], &rows[1]["damaged"]), (&json!("Old"), &Value::Null));
    let v = post(&a, "/api/builder/tidy", all);
    assert_eq!((v["skipped"].as_u64(), v["builds"].as_array().unwrap().len()), (Some(3), 1));
    assert_eq!(v["builds"][0]["armor"].as_array().unwrap().len(), 4);
}
#[test]
fn export_and_import_go_together() {
    let a = App::new();
    let b = get(&a, "/api/builder/start/reaper");
    let x = post(&a, "/api/builder/export", b.clone());
    assert!(x["code"].as_str().unwrap().starts_with("SB1-"));
    assert!(!x["parts"].as_array().unwrap().is_empty());
    let back = post(&a, "/api/builder/import", json!({"text": x["code"]}));
    assert_eq!(back["build"], b);
    let (status, e) = send(&a, "POST", "/api/builder/import", &json!({"text": "nothing"}));
    assert_eq!(status, 400);
    assert!(e["error"].as_str().unwrap().contains("No build code"));
}
#[test]
fn combos_can_be_opened() {
    let a = App::new();
    let list = get(&a, "/api/builder/combos");
    let n = list.as_array().unwrap().len();
    assert!(n > 30);
    assert_eq!(get(&a, &format!("/api/builder/combos/{}", n - 1))["name"], list[n - 1]["name"]);
    assert_eq!(a.serve("/api/builder/combos/9999").status, 404);
}
#[test]
fn bad_requests_get_an_answer_and_not_a_crash() {
    let a = App::new();
    for url in ["evaluate", "rank", "summary", "tidy", "export", "import"] {
        for body in ["", "{", "[]", "7", "{\"classes\":5}", "{\"build\":3}"] {
            let r = a.handle("POST", &format!("/api/builder/{url}"), body.as_bytes());
            assert_eq!(r.status, 400, "{url} {body}");
        }
    }
    let big = vec![b' '; 13_000_000];
    assert_eq!(a.handle("POST", "/api/builder/evaluate", &big).status, 413);
    assert_eq!(a.handle("POST", "/api/builder/nope", b"{}").status, 404);
    assert_eq!(a.handle("POST", "/api/nav", b"{}").status, 405);
    assert_eq!(a.handle("DELETE", "/", b"").status, 405);
}
#[test]
fn strange_numbers_do_not_break_the_damage() {
    let a = App::new();
    let mut b = get(&a, "/api/builder/start/battlemage");
    b["extra"] = json!([{"attr": "Attack speed", "op": "x", "v": -5.0}, {"attr": "Cast speed", "op": "+", "v": 1e308}, {"attr": "Max mana", "op": "+", "v": -1e308}]);
    b["target"] = json!({"name": "", "health": -5, "armor": -100, "count": 4000000000u32});
    b["spells"][0]["hits"] = json!(1e300);
    let v = post(&a, "/api/builder/evaluate", b);
    assert!(v["report"]["dps"].as_f64().is_some_and(|d| d.is_finite() && d >= 0.0), "{}", v["report"]["dps"]);
}
/// Works on its own thread, so that an endless loop fails instead of hanging the tests.
fn in_time(what: String, url: &'static str, body: Value) -> Value {
    let (done, result) = std::sync::mpsc::channel();
    std::thread::spawn(move || done.send(post(&App::new(), url, body)));
    result.recv_timeout(std::time::Duration::from_secs(20)).unwrap_or_else(|_| panic!("no answer in time: {what}"))
}
#[test]
fn huge_numbers_still_give_a_damage() {
    let a = App::new();
    let start = get(&a, "/api/builder/start/battlemage");
    let line = |attr: &str, op: &str, v: f64| json!({"attr": attr, "op": op, "v": v});
    let mut cases = vec![];
    for v in [1e308, -1e308] {
        let mut all = vec![];
        for (attr, _) in superior_builds::builder::stats::BASES {
            let lines = vec![line(attr, "+", v), line(attr, "+", v), line(attr, "%", v), line(attr, "x", v), line(attr, "x", v)];
            all.extend(lines.clone());
            let mut b = start.clone();
            b["extra"] = json!(lines);
            cases.push((format!("{attr} {v}"), b));
        }
        let mut b = start.clone();
        b["extra"] = json!(all);
        b["target"] = json!({"name": "", "health": v, "armor": v, "count": u32::MAX});
        for s in b["spells"].as_array_mut().unwrap() {
            s["hits"] = json!(v);
        }
        for s in post(&a, "/api/builder/evaluate", start.clone())["report"]["stacks"].as_array().unwrap() {
            b["stacks"][s["name"].as_str().unwrap()] = json!(v);
        }
        cases.push((format!("everything {v}"), b));
    }
    let builds: Vec<&Value> = cases.iter().map(|(_, b)| b).collect();
    let rows = in_time("summary".into(), "/api/builder/summary", json!({ "builds": builds }));
    for ((what, _), row) in cases.iter().zip(rows["builds"].as_array().unwrap()) {
        assert!(row["dps"].is_number(), "{what}: {row}");
    }
    for (what, b) in cases.into_iter().filter(|(what, _)| what.contains("everything") || what.contains("Critical")) {
        let r = &in_time(what.clone(), "/api/builder/evaluate", b)["report"];
        for key in ["dps", "burst", "total"] {
            assert!(r[key].is_number(), "{what}: {key}");
        }
        assert!(r["parts"].as_array().unwrap().iter().all(|p| p["dps"].is_number() && p["share"].is_number()), "{what}: {}", r["parts"]);
    }
}
#[test]
fn numbers_a_player_would_type_stay_as_they_are() {
    let a = App::new();
    let mut b = get(&a, "/api/builder/start/battlemage");
    b["extra"] = json!([{"attr": "Attack damage", "op": "+", "v": 1234567.5}, {"attr": "Max mana", "op": "%", "v": -0.25}]);
    b["target"]["health"] = json!(50_000_000.0);
    assert_eq!(post(&a, "/api/builder/tidy", json!({"builds": [b.clone()]}))["builds"][0], b);
}
#[test]
fn endless_lists_are_cut_short() {
    let a = App::new();
    let mut b = get(&a, "/api/builder/start/battlemage");
    let codes: Vec<Value> = get(&a, "/api/builder/catalog")["passives"].as_array().unwrap().iter().map(|p| json!({"code": p["code"], "choice": 0})).collect();
    b["passives"] = json!(codes);
    assert_eq!(post(&a, "/api/builder/tidy", json!({"builds": [b.clone()]}))["builds"][0]["passives"], b["passives"], "every passive once is fine");
    b["passives"] = json!(codes.iter().cycle().take(codes.len() * 20).collect::<Vec<_>>());
    b["weapon"]["gems"] = json!(vec![json!({"id": "x", "rarity": "epic"}); 5000]);
    let b = &post(&a, "/api/builder/tidy", json!({"builds": [b]}))["builds"][0];
    assert!(b["passives"].as_array().unwrap().len() <= 1000 && b["weapon"]["gems"].as_array().unwrap().len() <= 100);
}
#[test]
fn an_imported_code_is_cut_down_too() {
    let mut b = superior_builds::builder::model::Build::new();
    b.extra.push(superior_builds::builder::model::Bonus::new("Critical damage", superior_builds::builder::model::Op::Total, 1e308));
    b.target.health = 1e300;
    let code = superior_builds::builder::code::encode(&b);
    let back = &post(&App::new(), "/api/builder/import", json!({"text": code}))["build"];
    assert!(back["extra"][0]["v"].as_f64().unwrap() <= 1e9 && back["target"]["health"].as_f64().unwrap() <= 1e9, "{back}");
}

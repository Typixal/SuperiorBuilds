//! What must stay in the guides of the old site. `web/tests/old.test.ts` checks that the new pages have a place for all of it.
use serde_json::Value;

const KEPT: &str = include_str!("kept.json");

fn page(name: &str) -> &'static str {
    match name {
        "all-builds" => include_str!("../content/pages/all-builds.html"),
        "commands" => include_str!("../content/pages/commands.html"),
        "max-damage" => include_str!("../content/pages/max-damage.html"),
        "max-spell" => include_str!("../content/pages/max-spell.html"),
        _ => panic!("no page {name}"),
    }
}
fn guide() -> Value {
    let json = page("all-builds").split_once("<script id=\"data\" type=\"application/json\">").unwrap().1;
    serde_json::from_str(json.split_once("</script>").unwrap().0).unwrap()
}
fn list(v: &Value) -> &Vec<Value> {
    v.as_array().unwrap()
}

#[test]
fn every_class_build_pair_and_list_is_still_there() {
    let (d, kept): (Value, Value) = (guide(), serde_json::from_str(KEPT).unwrap());
    for (b, k) in list(&d["bd"]).iter().zip(list(&kept["builds"])) {
        assert_eq!((&b["c"], &b["name"]), (&k[0], &k[1]));
    }
    for (p, k) in list(&d["pb"]).iter().zip(list(&kept["pairs"])) {
        assert_eq!(&p["n"], k);
    }
    for (key, n) in kept["counts"].as_object().unwrap() {
        let len = d[key].as_array().map(Vec::len).or(d[key].as_object().map(|o| o.len()));
        assert_eq!(len, Some(n.as_u64().unwrap() as usize), "{key}");
    }
}
#[test]
fn every_guide_section_is_still_there() {
    let kept: Value = serde_json::from_str(KEPT).unwrap();
    for (name, ids) in kept["anchors"].as_object().unwrap() {
        let html = page(name);
        for id in list(ids) {
            assert!(html.contains(&format!("id=\"{}\"", id.as_str().unwrap())), "{name} {id}");
        }
    }
}

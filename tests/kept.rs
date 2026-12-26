//! Everything that was in version 1.0.0 must stay in the app, except the exploits page.
use serde_json::Value;
use superior_builds::app::App;

const KEPT: &str = include_str!("kept.json");

fn body(a: &App, url: &str) -> String {
    let r = a.serve(url.split('#').next().unwrap());
    assert_eq!(r.status, 200, "{url}");
    String::from_utf8(r.body.into_owned()).unwrap()
}
fn guide(a: &App) -> Value {
    let html = body(a, "/pages/all-builds.html");
    let json = html.split_once("<script id=\"data\" type=\"application/json\">").unwrap().1;
    serde_json::from_str(json.split_once("</script>").unwrap().0).unwrap()
}
fn list(v: &Value) -> &Vec<Value> {
    v.as_array().unwrap()
}

#[test]
fn every_page_is_still_in_the_menu() {
    let a = App::new();
    let nav: Value = serde_json::from_str(&body(&a, "/api/nav")).unwrap();
    let now: Vec<&Value> = list(&nav).iter().flat_map(|g| list(&g["items"])).map(|i| &i["url"]).collect();
    let kept: Value = serde_json::from_str(KEPT).unwrap();
    for url in list(&kept["nav"]) {
        assert!(now.contains(&url), "{url} is gone");
        body(&a, url.as_str().unwrap());
    }
}
#[test]
fn every_class_build_pair_and_list_is_still_there() {
    let a = App::new();
    let (d, kept): (Value, Value) = (guide(&a), serde_json::from_str(KEPT).unwrap());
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
    let a = App::new();
    let kept: Value = serde_json::from_str(KEPT).unwrap();
    for (page, ids) in kept["anchors"].as_object().unwrap() {
        let html = body(&a, &format!("/pages/{page}.html"));
        for id in list(ids) {
            assert!(html.contains(&format!("id=\"{}\"", id.as_str().unwrap())), "{page} {id}");
        }
    }
}

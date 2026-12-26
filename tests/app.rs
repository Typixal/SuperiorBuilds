use serde_json::Value;
use superior_builds::app::*;

fn json(a: &App, u: &str) -> Value {
    let r = a.serve(u);
    assert_eq!(r.status, 200, "{u}");
    assert_eq!(r.mime, "application/json");
    serde_json::from_slice(&r.body).unwrap()
}
fn hit_urls(a: &App, q: &str) -> Vec<String> {
    json(a, &format!("/api/search?q={q}"))
        .as_array()
        .unwrap()
        .iter()
        .map(|h| h["url"].as_str().unwrap().to_string())
        .collect()
}

#[test]
fn root_is_the_shell_page() {
    let r = App::new().serve("/");
    assert_eq!((r.status, r.mime), (200, "text/html; charset=utf-8"));
}
#[test]
fn every_tab_loads() {
    let a = App::new();
    let nav = json(&a, "/api/nav");
    let items: Vec<&Value> = nav
        .as_array()
        .unwrap()
        .iter()
        .flat_map(|g| g["items"].as_array().unwrap())
        .collect();
    assert_eq!(items.len(), 21, "19 from version 1 plus the builder and the combo library");
    for i in items {
        let u = i["url"].as_str().unwrap().split('#').next().unwrap();
        let r = a.serve(u);
        assert_eq!(r.status, 200, "{u}");
        assert!(r.body.len() > 500, "{u}");
    }
}
#[test]
fn the_interface_files_load() {
    let a = App::new();
    for (url, mime) in [
        ("/ui/app.css", "text/css; charset=utf-8"),
        ("/ui/app.js", "text/javascript; charset=utf-8"),
        ("/ui/builder.js", "text/javascript; charset=utf-8"),
        ("/ui/dom.js", "text/javascript; charset=utf-8"),
        ("/ui/logic.js", "text/javascript; charset=utf-8"),
        ("/ui/saves.js", "text/javascript; charset=utf-8"),
        ("/ui/engine.js", "text/javascript; charset=utf-8"),
        ("/ui/worker.js", "text/javascript; charset=utf-8"),
    ] {
        let r = a.serve(url);
        assert_eq!((r.status, r.mime), (200, mime), "{url}");
    }
    let shell = String::from_utf8(a.serve("/").body.into_owned()).unwrap();
    assert!(shell.contains("/ui/app.css") && shell.contains("/ui/app.js"));
}
#[test]
fn no_page_is_marked_as_older() {
    let a = App::new();
    assert!(!json(&a, "/api/nav").to_string().contains("older"));
    let shell = String::from_utf8(a.serve("/").body.into_owned()).unwrap();
    assert!(!shell.contains("older SUPERIOR"));
    assert!(!shell.contains("In (1)"));
}
#[test]
fn codex_data_loads_beside_its_page() {
    let r = App::new().serve("/codex/classes.json");
    assert_eq!((r.status, r.mime), (200, "application/json"));
}
#[test]
fn unknown_paths_are_404() {
    let a = App::new();
    for u in [
        "/nope",
        "/pages/../Cargo.toml",
        "/api/table/nope",
        "/pages/",
    ] {
        assert_eq!(a.serve(u).status, 404, "{u}");
    }
}
#[test]
fn query_is_url_decoded() {
    let a = App::new();
    assert_eq!(hit_urls(&a, "greater%20beam"), hit_urls(&a, "greater+beam"));
    assert!(!hit_urls(&a, "Ragnar%C3%B6k").is_empty());
    assert!(hit_urls(&a, "%").is_empty());
    assert!(hit_urls(&a, "%26").is_empty());
}
#[test]
fn search_reaches_every_part() {
    let a = App::new();
    for (q, url) in [
        ("cursebound+beam", "/pages/max-damage.html"),
        ("why+blood+wins", "/pages/max-spell.html"),
        ("rage+of+stars", "/pages/all-builds.html#gear"),
        ("portal+jump", "/pages/all-builds.html#spells"),
        ("commands+to+avoid", "/pages/commands.html"),
        ("warpath+runic+conductor", "/codex/index.html#battlemage"),
        ("endless+death+sentence", "/codex/index.html#builds"),
        ("warpath", "/api/table/skills"),
        ("dominion+crown", "/api/table/passives"),
        ("searing+focus", "/api/table/multipliers"),
        ("greater_geo_beam", ""),
        ("greater_earth_beam", "/api/table/beams"),
    ] {
        let u = hit_urls(&a, q);
        if url.is_empty() {
            assert!(u.is_empty(), "{q}: {u:?}")
        } else {
            assert!(u.iter().any(|x| x.starts_with(url)), "{q}: {u:?}")
        }
    }
}
#[test]
fn policy_blocks_the_network() {
    assert!(CSP.contains("default-src 'self'"));
    assert!(!CSP.contains("http"));
}
#[test]
fn policy_keeps_other_sites_from_framing_the_app() {
    for rule in ["frame-ancestors 'self'", "base-uri 'none'", "form-action 'self'", "object-src 'none'"] {
        assert!(CSP.contains(rule), "{rule}");
    }
}
#[test]
fn the_host_sends_the_same_policy() {
    assert!(include_str!("../vercel.json").contains(&format!("\"{CSP}\"")));
}
#[test]
fn policy_allows_the_build_guide_calculator() {
    // all-builds.html computes weapon damage with `new Function`.
    assert!(CSP.contains("'unsafe-eval'"));
}
#[test]
fn snippets_have_no_empty_parts() {
    let hits = json(&App::new(), "/api/search?q=rage+of+stars");
    let s = hits[0]["snippet"].as_str().unwrap();
    assert!(!s.contains(". ."), "{s}");
}
#[test]
fn every_page_uses_the_app_theme() {
    let a = App::new();
    for u in [
        "/pages/max-damage.html",
        "/pages/max-spell.html",
        "/pages/all-builds.html",
        "/pages/commands.html",
        "/codex/index.html",
    ] {
        let html = String::from_utf8(a.serve(u).body.into_owned()).unwrap();
        assert!(html.contains("app theme"), "{u}");
        assert!(!html.contains("fonts.googleapis"), "{u}");
    }
}
#[test]
fn home_lists_every_class() {
    let c = json(&App::new(), "/api/classes");
    let c = c.as_array().unwrap();
    assert_eq!(c.len(), 25);
    let b = c.iter().find(|x| x["id"] == "battlemage").unwrap();
    assert_eq!(
        (b["name"].as_str(), b["role"].as_str()),
        (Some("Battlemage"), Some("Spell engine"))
    );
    assert!(b["color"].as_str().unwrap().starts_with('#'));
}
#[test]
fn nothing_leads_to_the_exploits_page() {
    let a = App::new();
    assert_eq!(a.serve("/api/exploits").status, 404);
    assert!(!json(&a, "/api/nav").to_string().contains("xploit"));
    for u in ["/", "/pages/max-damage.html", "/pages/max-spell.html", "/pages/all-builds.html", "/pages/commands.html", "/codex/index.html", "/ui/app.js"] {
        let body = String::from_utf8(a.serve(u).body.into_owned()).unwrap();
        for word in ["Exploits tab", "Exploits page", "/api/exploits"] {
            assert!(!body.contains(word), "{u} mentions {word}");
        }
    }
    for q in ["exploits", "acupuncture+needle+cap", "cataclysm+damage+caps"] {
        assert!(json(&a, &format!("/api/search?q={q}")).as_array().unwrap().iter().all(|h| h["section"] != "Exploits"), "{q}");
    }
}
#[test]
fn guide_pages_no_longer_repeat_the_exploits() {
    let a = App::new();
    for u in ["/pages/max-damage.html", "/pages/max-spell.html"] {
        let html = String::from_utf8(a.serve(u).body.into_owned()).unwrap();
        assert!(!html.contains("#bugs") && !html.contains("id=\"bugs\"") && !html.contains("Suggested fix"), "{u}");
        assert!(html.contains("</main></body></html>"), "{u}");
    }
}
#[test]
fn text_has_no_long_dashes() {
    let a = App::new();
    for u in [
        "/", "/pages/max-damage.html", "/pages/max-spell.html", "/pages/commands.html",
        "/codex/index.html", "/codex/classes.json", "/api/table/skills", "/api/table/passives",
    ] {
        let body = String::from_utf8(a.serve(u).body.into_owned()).unwrap();
        let n = body.matches(['—', '–']).count();
        assert_eq!(n, 0, "{u}");
    }
    // One in-game item description, used by four items, is quoted as the game writes it.
    let builds = String::from_utf8(a.serve("/pages/all-builds.html").body.into_owned()).unwrap();
    assert_eq!(builds.matches(['—', '–']).count(), 4);
}
#[test]
fn perk_rank_values_start_on_their_own_line() {
    let body = String::from_utf8(App::new().serve("/api/table/skills").body.into_owned()).unwrap();
    assert!(body.contains(r"return 25% of that cost.\nr4: Mana returned 50%"));
}

/// The data block that the All Builds page draws itself from.
fn guide_data(a: &App) -> Value {
    let html = String::from_utf8(a.serve("/pages/all-builds.html").body.into_owned()).unwrap();
    let (_, rest) = html.split_once("<script id=\"data\" type=\"application/json\">").unwrap();
    serde_json::from_str(rest.split_once("</script>").unwrap().0).unwrap()
}
fn codex_classes(a: &App) -> Vec<Value> {
    let all = json(a, "/codex/classes.json");
    all.as_array().unwrap().iter().filter(|c| c["k"] == "c").cloned().collect()
}
fn letters(parts: &[&Value]) -> String {
    let mut out = String::new();
    for p in parts {
        let s = p.as_array().map_or_else(
            || p.as_str().unwrap_or("").to_string(),
            |a| a.iter().filter_map(Value::as_str).collect(),
        );
        out.extend(s.chars().filter(|c| c.is_alphanumeric()));
    }
    out
}

#[test]
fn all_three_copies_of_the_skill_text_agree() {
    let a = App::new();
    let (codex, guide) = (codex_classes(&a), guide_data(&a));
    let table: Vec<Value> = serde_json::from_str(include_str!("../content/data/codex_classes.json")).unwrap();
    for t in &table {
        let id = &t["id"];
        let c = codex.iter().find(|c| c["id"] == *id).unwrap();
        let g = guide["cl"].as_array().unwrap().iter().find(|c| c["id"] == *id).unwrap();
        let (t, c, g) = (t["skills"].as_array().unwrap(), c["ab"].as_array().unwrap(), g["a"].as_array().unwrap());
        assert_eq!((t.len(), t.len()), (c.len(), g.len()), "{id}");
        for ((t, c), g) in t.iter().zip(c).zip(g) {
            let name = &t["name"];
            assert_eq!((name, name), (&c["n"], &g[0]), "{id}");
            let want = letters(&[&t["description"], &t["ranks"]]);
            assert_eq!(want, letters(&[&c["d"], &c["rk"]]), "{name}");
            assert_eq!(want, letters(&[&g[1], &g[6]]), "{name}");
            let perks = |list: &Value, n: &str, x: &str| -> Vec<String> {
                list.as_array().into_iter().flatten().map(|p| {
                    if p.is_object() { letters(&[&p[n], &p[x]]) }
                    else { p.as_array().unwrap().iter().filter(|v| v.is_string()).map(|v| letters(&[v])).collect() }
                }).collect()
            };
            let want = perks(&t["perks"], "name", "text");
            assert_eq!(want, perks(&c["pk"], "", ""), "{name}");
            assert_eq!(want, perks(&g[2], "", ""), "{name}");
        }
    }
}
/// Skill names in tree order, each with the skill it requires.
fn chain<'a>(g: &'a Value, id: &Value) -> Vec<(&'a str, &'a str)> {
    let c = g["cl"].as_array().unwrap().iter().find(|c| c["id"] == *id).unwrap();
    c["a"].as_array().unwrap().iter().map(|a| (a[0].as_str().unwrap(), a[5].as_str().unwrap())).collect()
}
#[test]
fn every_required_skill_exists() {
    let g = guide_data(&App::new());
    for c in g["cl"].as_array().unwrap() {
        let all = chain(&g, &c["id"]);
        for (name, needs) in &all {
            assert!(needs.is_empty() || all.iter().any(|(n, _)| n == needs), "{name} needs {needs}");
        }
    }
    assert_eq!(chain(&g, &"soulbinder".into())[1], ("I Bid Thee Kneel", "Bear My Mark Upon Thy Flesh"));
}
#[test]
fn pirate_is_open_and_five_classes_are_not() {
    let a = App::new();
    let guide = guide_data(&a);
    let mut locked = Vec::new();
    for c in codex_classes(&a) {
        let g = guide["cl"].as_array().unwrap().iter().find(|g| g["id"] == c["id"]).unwrap();
        let open = c["st"] == "released";
        assert_eq!(open, g["lk"] == "", "{}", c["id"]);
        assert_eq!(!open, c["watch"].to_string().contains("Supporters only") || c["st"] == "testing", "{}", c["id"]);
        if !open {
            locked.push(c["id"].as_str().unwrap().to_string());
        }
    }
    locked.sort();
    assert_eq!(locked, ["gunslinger", "paladin", "reaper", "soulbinder", "warmonger"]);
}
#[test]
fn skill_and_item_indexes_point_at_real_entries() {
    let a = App::new();
    for c in codex_classes(&a) {
        let n = c["ab"].as_array().unwrap().len() as i64;
        let used = c["g"].as_object().unwrap().values().flat_map(|v| v.as_array().unwrap());
        assert!(used.map(|i| i.as_i64().unwrap()).all(|i| i < n), "{}", c["id"]);
        let nodes = c["tr"]["p"].as_array().unwrap();
        assert_eq!(nodes.iter().map(|p| p[2].as_i64().unwrap()).max(), Some(n - 1), "{}", c["id"]);
        let links = c["tr"]["l"].as_array().unwrap().iter().flat_map(|l| l.as_array().unwrap());
        assert!(links.map(|i| i.as_u64().unwrap() as usize).all(|i| i < nodes.len()), "{}", c["id"]);
    }
    let g = guide_data(&a);
    let items = g["it"].as_array().unwrap();
    for (id, i) in g["pos"].as_object().unwrap() {
        assert_eq!(items[i.as_u64().unwrap() as usize][0], *id);
    }
    let cursed: Vec<&str> = g["cu"].as_array().unwrap().iter()
        .map(|c| items[c[0].as_u64().unwrap() as usize][0].as_str().unwrap()).collect();
    assert!(cursed.iter().all(|id| id.starts_with("enigmatic")), "{cursed:?}");
}
#[test]
fn point_totals_match_the_skill_order() {
    let g = guide_data(&App::new());
    for b in g["bd"].as_array().unwrap() {
        let all = chain(&g, &b["c"]);
        let want: Vec<&str> = b["ord"].as_array().unwrap().iter().map(|w| w.as_str().unwrap()).collect();
        let mut taken: Vec<&str> = Vec::new();
        for w in &want {
            let mut at = *w;
            while !at.is_empty() && !taken.contains(&at) {
                taken.push(at);
                at = all.iter().find(|(n, _)| *n == at).unwrap().1;
            }
        }
        let depth = taken.len();
        let filler: Vec<&str> = all.iter().map(|a| a.0).filter(|n| taken.contains(n) && !want.contains(n)).collect();
        assert_eq!(b["pt"][0], depth, "{}", b["c"]);
        assert_eq!(b["pt"][1], want.len() * 12 + filler.len(), "{}", b["c"]);
        assert_eq!(b["pt"][2].as_array().unwrap().iter().collect::<Vec<_>>(), filler, "{}", b["c"]);
    }
}
#[test]
fn every_keystone_is_in_the_passive_tree() {
    let g = guide_data(&App::new());
    let ks = g["ks"].as_array().unwrap();
    assert_eq!(ks.iter().filter(|k| k[3] == "keystone").count(), 40);
    let usurper = ks.iter().find(|k| k[1] == "Usurper").unwrap();
    assert_eq!(usurper[4], 10);
    assert!(ks.iter().all(|k| k[1] != "1$s"), "pet unlock without a name");
}
#[test]
fn pages_describe_pack_2_0_4() {
    let a = App::new();
    let page = |u: &str| String::from_utf8(a.serve(u).body.into_owned()).unwrap();
    let guide = page("/pages/all-builds.html");
    for old in ["hpm:spanner", "Timber and Tide", "Boarding Party", "level that trait", "level through use"] {
        assert!(!guide.contains(old), "{old}");
    }
    assert!(guide.contains("Superior v2.0.4") && guide.contains("Passive Skill Points"));
    let codex = page("/codex/index.html") + &page("/codex/classes.json");
    for old in ["Timber and Tide", "Boarding Party", "one unique boss kill", "Hold Weapon Ability to channel a lesser beam"] {
        assert!(!codex.contains(old), "{old}");
    }
    for p in [&guide, &codex] {
        assert!(p.contains("at most once per second"));
        assert!(p.contains("Reduces damage taken by 5% per level."));
    }
    let mats = guide_data(&a);
    let mt = |id: &str| mats["mt"].as_array().unwrap().iter().find(|m| m[7] == id).unwrap().clone();
    let pearl = mt("alexscaves_pearl");
    assert_eq!([&pearl[1], &pearl[2], &pearl[3], &pearl[4]].map(|v| v.as_f64()), [Some(5.0), Some(3.0), Some(6.0), Some(650.0)]);
    let crab = mt("quark_crab_shell");
    assert_eq!((crab[2].as_f64(), crab[4].as_f64()), (Some(4.5), Some(400.0)));
}
#[test]
fn builds_for_open_classes_only_need_open_classes() {
    let g = guide_data(&App::new());
    let open = |id: &Value| g["cl"].as_array().unwrap().iter().any(|c| c["id"] == *id && c["lk"] == "");
    for b in g["bd"].as_array().unwrap().iter().filter(|b| open(&b["c"])) {
        for c in b["combo"].as_array().unwrap() {
            assert!(open(&c[0]), "{} needs {}", b["c"], c[0]);
        }
        for c in b["sup"].as_array().into_iter().flatten() {
            assert!(!open(&c[0]), "{} hides {}", b["c"], c[0]);
        }
    }
}

//! The content that the engine and the data scripts read, and the list of classes.
use serde_json::Value;
use superior_builds::app::handle;

const ALL_BUILDS: &str = include_str!("../content/pages/all-builds.html");
const MAX_DAMAGE: &str = include_str!("../content/pages/max-damage.html");
const MAX_SPELL: &str = include_str!("../content/pages/max-spell.html");
const COMMANDS: &str = include_str!("../content/pages/commands.html");
const CODEX_PAGE: &str = include_str!("../content/codex/index.html");
const CODEX: &str = include_str!("../content/codex/classes.json");
const SKILLS: &str = include_str!("../content/data/codex_classes.json");
const PASSIVES: &str = include_str!("../content/data/passives.txt");

#[test]
fn every_class_has_a_name_role_and_colour() {
    let r = handle("GET", "/api/classes", b"");
    let c: Vec<Value> = serde_json::from_slice(&r.body).unwrap();
    assert_eq!((r.status, c.len()), (200, 25));
    let b = c.iter().find(|x| x["id"] == "battlemage").unwrap();
    assert_eq!((b["name"].as_str(), b["role"].as_str()), (Some("Battlemage"), Some("Spell engine")));
    assert!(b["color"].as_str().unwrap().starts_with('#'));
}
#[test]
fn unknown_paths_are_404() {
    for u in ["/", "/nope", "/api/nav", "/api/exploits", "/api/builder/nope", "/pages/all-builds.html"] {
        assert_eq!(handle("GET", u, b"").status, 404, "{u}");
    }
}
#[test]
fn nothing_leads_to_the_exploits_page() {
    for (name, body) in [("max damage", MAX_DAMAGE), ("max spell", MAX_SPELL), ("all builds", ALL_BUILDS), ("commands", COMMANDS), ("codex", CODEX_PAGE)] {
        for word in ["Exploits tab", "Exploits page", "/api/exploits"] {
            assert!(!body.contains(word), "{name} mentions {word}");
        }
    }
}
#[test]
fn guide_pages_no_longer_repeat_the_exploits() {
    for html in [MAX_DAMAGE, MAX_SPELL] {
        assert!(!html.contains("#bugs") && !html.contains("id=\"bugs\"") && !html.contains("Suggested fix"));
        assert!(html.contains("</main></body></html>"));
    }
}
#[test]
fn text_has_no_long_dashes() {
    let skills = serde_json::from_str::<Value>(SKILLS).unwrap().to_string();
    for (name, body) in [("max damage", MAX_DAMAGE), ("max spell", MAX_SPELL), ("commands", COMMANDS), ("codex page", CODEX_PAGE), ("codex", CODEX), ("skills", &skills), ("passives", PASSIVES)] {
        assert_eq!(body.matches(['—', '–']).count(), 0, "{name}");
    }
    // One in-game item description, used by four items, is quoted as the game writes it.
    assert_eq!(ALL_BUILDS.matches(['—', '–']).count(), 4);
}
#[test]
fn perk_rank_values_start_on_their_own_line() {
    let skills = serde_json::from_str::<Value>(SKILLS).unwrap().to_string();
    assert!(skills.contains(r"return 25% of that cost.\nr4: Mana returned 50%"));
}

/// The data block that the All Builds page draws itself from.
fn guide_data() -> Value {
    let (_, rest) = ALL_BUILDS.split_once("<script id=\"data\" type=\"application/json\">").unwrap();
    serde_json::from_str(rest.split_once("</script>").unwrap().0).unwrap()
}
fn codex_classes() -> Vec<Value> {
    let all = serde_json::from_str::<Value>(CODEX).unwrap();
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
    let (codex, guide) = (codex_classes(), guide_data());
    let table: Vec<Value> = serde_json::from_str(SKILLS).unwrap();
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
    let g = guide_data();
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
    let guide = guide_data();
    let mut locked = Vec::new();
    for c in codex_classes() {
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
    for c in codex_classes() {
        let n = c["ab"].as_array().unwrap().len() as i64;
        let used = c["g"].as_object().unwrap().values().flat_map(|v| v.as_array().unwrap());
        assert!(used.map(|i| i.as_i64().unwrap()).all(|i| i < n), "{}", c["id"]);
        let nodes = c["tr"]["p"].as_array().unwrap();
        assert_eq!(nodes.iter().map(|p| p[2].as_i64().unwrap()).max(), Some(n - 1), "{}", c["id"]);
        let links = c["tr"]["l"].as_array().unwrap().iter().flat_map(|l| l.as_array().unwrap());
        assert!(links.map(|i| i.as_u64().unwrap() as usize).all(|i| i < nodes.len()), "{}", c["id"]);
    }
    let g = guide_data();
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
    let g = guide_data();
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
    let g = guide_data();
    let ks = g["ks"].as_array().unwrap();
    assert_eq!(ks.iter().filter(|k| k[3] == "keystone").count(), 40);
    let usurper = ks.iter().find(|k| k[1] == "Usurper").unwrap();
    assert_eq!(usurper[4], 10);
    assert!(ks.iter().all(|k| k[1] != "1$s"), "pet unlock without a name");
}
#[test]
fn pages_describe_pack_2_0_4() {
    let guide = ALL_BUILDS;
    for old in ["hpm:spanner", "Timber and Tide", "Boarding Party", "level that trait", "level through use"] {
        assert!(!guide.contains(old), "{old}");
    }
    assert!(guide.contains("Superior v2.0.4") && guide.contains("Passive Skill Points"));
    let codex = [CODEX_PAGE, CODEX].concat();
    for old in ["Timber and Tide", "Boarding Party", "one unique boss kill", "Hold Weapon Ability to channel a lesser beam"] {
        assert!(!codex.contains(old), "{old}");
    }
    for p in [guide, &codex] {
        assert!(p.contains("at most once per second"));
        assert!(p.contains("Reduces damage taken by 5% per level."));
    }
    let mats = guide_data();
    let mt = |id: &str| mats["mt"].as_array().unwrap().iter().find(|m| m[7] == id).unwrap().clone();
    let pearl = mt("alexscaves_pearl");
    assert_eq!([&pearl[1], &pearl[2], &pearl[3], &pearl[4]].map(|v| v.as_f64()), [Some(5.0), Some(3.0), Some(6.0), Some(650.0)]);
    let crab = mt("quark_crab_shell");
    assert_eq!((crab[2].as_f64(), crab[4].as_f64()), (Some(4.5), Some(400.0)));
}
#[test]
fn builds_for_open_classes_only_need_open_classes() {
    let g = guide_data();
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

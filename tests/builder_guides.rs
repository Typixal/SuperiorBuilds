//! The stages of the two damage guides, as builds.
use superior_builds::builder::{analysis::*, catalog::Catalog, code, dps::*, model::*, rules::warnings, stats::Sheet};

const IDS: [&str; 11] = [
    "beam-crafted", "beam-epic", "beam-mythic", "beam-ancient", "slam-crafted", "slam-epic", "slam-mythic", "slam-ancient", "needles-start", "needles-mid",
    "needles-late",
];
fn c() -> &'static Catalog {
    Catalog::get()
}
fn build(id: &str) -> Build {
    guide_build(id).unwrap_or_else(|| panic!("{id}"))
}
fn all() -> impl Iterator<Item = (&'static str, Build)> {
    IDS.into_iter().map(|id| (id, build(id)))
}
fn about(a: f64, b: f64, off: f64) {
    assert!((a - b).abs() <= off * b, "{a} is not about {b}");
}

#[test]
fn every_stage_is_in_the_combo_library_after_the_others() {
    let list = combos(c());
    let first = list.iter().position(|k| k.kind == "Guide build").unwrap();
    assert_eq!(first, 56, "the older entries keep their numbers");
    assert_eq!(list.len(), first + IDS.len());
    for (n, id) in IDS.iter().enumerate() {
        assert_eq!(combo_build(c(), first + n).unwrap(), build(id));
        assert_eq!(list[first + n].name, build(id).name);
        assert_eq!(&list[first + n].guide, id);
        assert!(!list[first + n].why.is_empty() && !list[first + n].weaknesses.is_empty());
    }
    assert!(guide_build("nothing").is_none());
}
#[test]
fn every_name_in_them_exists() {
    let c = c();
    for (id, b) in all() {
        for p in &b.classes {
            let class = c.class(&p.id).unwrap_or_else(|| panic!("{id} {}", p.id));
            for (skill, rank) in &p.skills {
                assert!((1..=5).contains(rank) && class.skills.iter().any(|s| &s.name == skill), "{id} {skill}");
            }
            for pick in &p.picks {
                let (skill, perk) = pick.split_once('|').unwrap();
                assert!(class.skills.iter().any(|s| s.name == skill && s.perks.iter().any(|p| p.name == perk) || s.name == skill && s.options().iter().any(|(_, o)| o.iter().any(|o| o == perk))), "{id} {pick}");
            }
        }
        for (place, g) in b.gear().into_iter().filter(|(_, g)| !g.is_empty()) {
            assert!(g.parts.is_some() || c.item(&g.item).is_some(), "{id} {place} {}", g.item);
            assert!(g.affixes.iter().all(|a| c.affixes.iter().any(|k| k.id == a.id)), "{id} {place}");
            assert!(g.gems.iter().all(|a| c.gems.iter().any(|k| k.id == a.id)), "{id} {place}");
            for p in g.parts.iter().flat_map(|p| p.all()) {
                assert!(c.parts.contains_key(&p.id) && c.material(&p.material).is_some(), "{id} {}", p.id);
            }
        }
        assert!(b.passives.iter().all(|p| c.node(&p.code).is_some_and(|n| p.choice == 0 || p.choice < n.choices.len())), "{id}");
        assert!(b.small.iter().all(|(s, n)| c.small.iter().any(|k| &k.id == s && *n <= k.max)), "{id}");
        assert!(b.spells.iter().all(|s| c.spell(&s.id).is_some()), "{id}");
        assert!(b.elixirs.iter().all(|e| c.elixirs.iter().any(|k| &k.id == e)), "{id}");
        assert!(b.notes.contains("Not in the guide, so left empty here:\n- "), "{id}");
        let r = report(c, &b);
        let known: Vec<&str> = r.situations.iter().map(|s| s.name.as_str()).collect();
        assert!(b.switches.iter().all(|s| known.contains(&s.as_str())), "{id} {:?} not all in {known:?}", b.switches);
        assert!(b.stacks.keys().all(|s| r.stacks.iter().any(|k| &k.name == s)), "{id}");
        let back = code::decode(c, &code::encode(&b)).unwrap();
        assert!(back.skipped.is_empty(), "{id} {:?}", back.skipped);
    }
}
#[test]
fn the_pack_would_allow_them() {
    // What stays open is only what the guides leave open, and the ring that raises Acupuncture.
    for (id, b) in all() {
        for w in warnings(c(), &b) {
            assert!(w.text.contains(": pick ") || w.text.contains("without rings that raise it"), "{id}: {} {}", w.place, w.text);
        }
    }
}
#[test]
fn the_beam_has_the_guides_numbers() {
    // Without upgrades both count the same gear.
    let b = build("beam-crafted");
    let s = Sheet::of(c(), &b);
    about(s.value("Max mana"), 3200.0, 1e-9);
    assert!(s.value("Mana cost reduction") >= 1.0);
    let r = report(c(), &b);
    let value = |name: &str| r.stats.iter().find(|s| s.name == name).unwrap().value;
    about(value("Spell power"), 3.9, 0.03);
    about(value("Lightning spell power"), 6.6, 0.03);
    about(r.spells[0].hit * 20.0, 99_000.0, 0.05);
    assert_eq!(r.spells[0].casts, 1, "it never ends");
}
#[test]
fn the_slam_has_the_guides_numbers() {
    let r = report(c(), &build("slam-crafted"));
    let part = |name: &str| r.parts.iter().find(|p| p.name.contains(name)).unwrap_or_else(|| panic!("{name}"));
    // The detail reads "1102 damage, 10 times per minute". One primed slam comes every two minutes.
    let hit: f64 = part("Hammerfall").detail.split_once(' ').unwrap().0.parse().unwrap();
    about(hit, 1_100.0, 0.03);
    about(part("Worldeater").dps * 120.0, 1_100.0 * 76.8, 0.1);
}
#[test]
fn acupuncture_hits_as_often_as_it_has_needles() {
    for id in ["needles-start", "needles-mid", "needles-late"] {
        let b = build(id);
        let r = report(c(), &b);
        let value = |name: &str| r.stats.iter().find(|s| s.name == name).unwrap().value;
        let needles = (4.0 + f64::from(b.spells[0].level)) * value("Spell power") * value("Blood spell power");
        assert!((needles - b.spells[0].hits).abs() < 1.0, "{id}: {needles}, not {}", b.spells[0].hits);
    }
    about(report(c(), &build("needles-start")).spells[0].cast, 160.0, 0.03);
}

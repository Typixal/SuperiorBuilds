//! The passives that the build guide's own list lacks, and what they do to the damage.
use superior_builds::builder::{catalog::Catalog, code, dps::report, model::*, stats::Sheet};

fn c() -> &'static Catalog {
    Catalog::get()
}
fn node(name: &str) -> &'static superior_builds::builder::catalog::Node {
    c().passives.iter().find(|n| n.name == name).unwrap_or_else(|| panic!("{name}"))
}
fn with(names: &[&str]) -> Build {
    let passives = names.iter().map(|n| Passive { code: node(n).code.clone(), choice: 0 }).collect();
    Build { passives, ..Build::new() }
}
fn value(b: &Build, attr: &str) -> f64 {
    Sheet::of(c(), b).value(attr)
}
fn near(a: f64, b: f64) {
    assert!((a - b).abs() < 1e-6 * b.abs().max(1.0), "{a} instead of {b}");
}

#[test]
fn every_notable_of_the_pack_is_there() {
    assert_eq!(c().passives.len(), 183 + 494);
    assert_eq!(c().passives.iter().filter(|n| n.keystone).count(), 40);
    for name in ["Casting Tempo", "Mana Conservation", "Arcane Mastery", "Lightning Attunement", "Spell Echo", "Support Casting", "Spell Weave",
        "Spell Tempo", "Construct Network", "Projectile Control", "Blood Attunement", "Invocation Mastery"] {
        node(name);
    }
    let mut codes: Vec<&str> = c().passives.iter().map(|n| n.code.as_str()).collect();
    codes.sort_unstable();
    codes.dedup();
    assert_eq!(codes.len(), c().passives.len(), "a code is used twice");
    assert!(code::collisions(c()).is_empty(), "{:?}", code::collisions(c()));
}
#[test]
fn every_new_passive_can_be_read() {
    for n in &c().passives[183..] {
        assert!(!n.name.is_empty() && !n.text.is_empty() && n.points > 0, "{}", n.code);
        assert!(["warlock", "vanguard", "ranger", "beastmaster", "mining"].contains(&n.tree.as_str()), "{}: {}", n.name, n.tree);
        assert!(!n.text.contains(['{', '}', '§', '|']), "{}: {}", n.name, n.text);
        assert!(n.icon.is_none_or(|i| !c().icon(i).unwrap().is_empty()), "{}", n.name);
    }
}
#[test]
fn their_plain_numbers_count() {
    near(value(&with(&["Lightning Attunement"]), "Lightning spell power"), 1.08);
    near(value(&with(&["Arcane Mastery"]), "Spell power"), 1.08);
    near(value(&with(&["Arcane Mastery", "Construct Network"]), "Spell power"), 1.08);
}
#[test]
fn reduced_mana_cost_adds_up() {
    // It starts at zero, so counting it as a share of the start gave nothing.
    let mut b = with(&["Mana Conservation", "Frugal Casting", "Casting Tempo"]);
    b.passives[2].choice = 1;
    b.small.insert("warlock_1_reduced_spell_mana_cost".into(), 10);
    near(value(&b, "Mana cost reduction"), 0.06 + 0.06 + 0.10 + 0.10);
}
#[test]
fn passives_without_numbers_are_named_as_not_counted() {
    let r = report(c(), &with(&["Guided Arrows", "Hot Impact"]));
    for name in ["Guided Arrows", "Hot Impact"] {
        assert!(r.uncounted.iter().any(|u| u.contains(name)), "{name}: {:?}", r.uncounted);
    }
}
#[test]
fn spell_echo_repeats_an_instant_spell_every_eight_seconds() {
    let cast = |spell: &str, names: &[&str]| {
        let mut b = with(names);
        b.spells.push(SpellPick { id: spell.into(), level: 5, hits: 1.0 });
        b.extra.push(Bonus::new("Max mana", Op::Add, 5000.0));
        report(c(), &b)
    };
    let (without, echo) = (cast("irons_spellbooks:acupuncture", &[]), cast("irons_spellbooks:acupuncture", &["Spell Echo"]));
    assert_eq!(c().spell("irons_spellbooks:acupuncture").unwrap().cast_ticks, 0.0);
    // The spell is slower than the echo, so nearly every cast is repeated.
    let (one, gain) = (without.spells[0].dps, echo.dps - without.dps);
    assert!(gain > one * 0.6 && gain <= one, "{gain} on top of {one}");
    // Beams and spells with a cast time are not repeated.
    let slow = c().spells.iter().find(|s| s.cast == "Charged" && s.cast_ticks > 0.0 && s.formula.is_some()).unwrap();
    for id in ["superior_lib:greater_lightning_beam", slow.id.as_str()] {
        near(cast(id, &["Spell Echo"]).dps, cast(id, &[]).dps);
    }
}
#[test]
fn a_stat_without_a_known_start_shows_what_the_build_adds() {
    let r = report(c(), &with(&["Lingering Hex"]));
    let stat = r.stats.iter().find(|s| s.name == "Applied effect duration").unwrap();
    assert_eq!(stat.text, "+10%");
}

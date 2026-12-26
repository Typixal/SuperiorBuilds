//! Elixirs, summoned helpers and pets.
use superior_builds::builder::{analysis::analyse, catalog::Catalog, dps::*, export::*, model::*, rules::warnings};

fn c() -> &'static Catalog {
    Catalog::get()
}
fn near(a: f64, b: f64, off: f64) {
    assert!((a - b).abs() <= off, "{a} is not {b}");
}
fn holding(weapon: &str) -> Build {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon(weapon);
    b.target.armor = 0.0;
    b
}
fn drinking(mut b: Build, id: &str, roll: Roll) -> Report {
    b.elixirs.push(id.into());
    b.roll = roll;
    report(c(), &b)
}
fn part(r: &Report, name: &str) -> f64 {
    r.parts.iter().find(|p| p.name == name).map_or(0.0, |p| p.dps)
}
fn stat(r: &Report, name: &str) -> f64 {
    r.stats.iter().find(|s| s.name == name).map_or(f64::NAN, |s| s.value)
}

#[test]
fn an_elixir_counts_for_its_time_out_of_its_cooldown() {
    // Lowest: 5 s of +100% one handed damage, back after three times the longest 10 s.
    let r = drinking(holding("kensei"), "duelists_edge_elixir", Roll::Low);
    let share = r.stacks.iter().find(|s| s.name == "Average Duelist's Edge Elixir").unwrap();
    near(share.value, 5.0 / 30.0, 1e-6);
    near(stat(&r, "One handed melee damage"), 1.0 + 1.0 / 6.0, 1e-3);
    // Highest: 10 s of +200%, back in half the time.
    let r = drinking(holding("kensei"), "duelists_edge_elixir", Roll::High);
    near(stat(&r, "One handed melee damage"), 1.0 + 2.0 * 10.0 / 15.0, 1e-3);
}
#[test]
fn the_share_of_an_elixir_can_be_changed_but_not_above_always() {
    let mut b = holding("kensei");
    b.stacks.insert("Average Duelist's Edge Elixir".into(), 40.0);
    near(stat(&drinking(b, "duelists_edge_elixir", Roll::High), "One handed melee damage"), 3.0, 1e-6);
}
#[test]
fn affinity_and_mana_elixirs_help_spells() {
    let mut b = Build::new();
    b.spells.push(SpellPick { id: "irons_spellbooks:fireball".into(), level: 1, hits: 1.0 });
    let before = report(c(), &b);
    let fire = drinking(b.clone(), "fire_affinity_elixir", Roll::High);
    assert!(stat(&fire, "Fire spell power") > 1.0);
    assert!(stat(&drinking(b, "mana_elixir", Roll::High), "Mana regen") > stat(&before, "Mana regen").max(1.0));
}
#[test]
fn every_elixir_is_counted_harmless_or_explained() {
    for e in &c().elixirs {
        let r = drinking(holding("kensei"), &e.id, Roll::Middle);
        let counted = r.stacks.iter().any(|s| s.name == format!("Average {}", e.name)) || stat(&r, "Mana regen") > 1.0;
        assert!(counted || r.no_damage.contains(&e.name) || r.uncounted.iter().any(|u| u.starts_with(&e.name) && u.contains(':')), "{}", e.name);
    }
}
#[test]
fn elixirs_raise_damage_over_time() {
    let mut b = holding("shinobi");
    b.classes.push(ClassPick { id: "shinobi".into(), skills: [("Afflicted Edge".to_string(), 5)].into(), ..Default::default() });
    let poison = |r: &Report| r.parts.iter().filter(|p| p.name.starts_with("Poison")).map(|p| p.dps).sum::<f64>();
    let (before, after) = (poison(&report(c(), &b)), poison(&drinking(b, "lingering_venom_elixir", Roll::High)));
    assert!(before > 0.0 && after > before * 1.2, "{before} {after}");
}

#[test]
fn helpers_keep_fighting_after_one_cast() {
    // Three wolves at 4.5 damage, one bite a second for what is left of the minute.
    let mut b = Build::new();
    b.target.armor = 0.0;
    b.spells.push(SpellPick { id: "refined_mod:summon_wolves".into(), level: 1, hits: 1.0 });
    let r = report(c(), &b);
    let line = &r.spells[0];
    assert_eq!(line.casts, 1);
    assert!(line.dps > 3.0 * 4.5 * 0.9 && line.dps <= 3.0 * 4.5, "{}", line.dps);
    // Nothing before they are there, and never more than their steady damage.
    assert!(r.burst <= r.dps * 1.3, "{} {}", r.burst, r.dps);
    b.extra.push(Bonus::new("Summon damage", Op::Base, 1.0));
    near(report(c(), &b).spells[0].dps, line.dps * 2.0, 1e-6);
    b.extra.push(Bonus::new("Pet attack damage multiplier", Op::Base, 0.5));
    near(report(c(), &b).spells[0].dps, line.dps * 3.0, 1e-6);
}
#[test]
fn every_helper_belongs_to_a_spell_that_counts() {
    for id in c().helpers.keys() {
        let sp = c().spell(id).unwrap_or_else(|| panic!("{id}"));
        let mut b = Build::new();
        b.spells.push(SpellPick { id: id.clone(), level: sp.max.max(1), hits: 1.0 });
        let r = report(c(), &b);
        assert!(r.uncounted.is_empty() && r.spells[0].cast > 0.0, "{id} {:?}", r.uncounted);
    }
}

fn with_pet(name: &str) -> Build {
    let mut b = holding("kensei");
    b.stacks.insert(format!("Pet: {name}"), 1.0);
    b
}
#[test]
fn a_pet_attacks_once_a_second() {
    let mut b = with_pet("Tiger");
    let r = report(c(), &b);
    near(part(&r, "Tiger"), 12.0, 1e-6);
    b.extra.push(Bonus::new("Pet attack damage multiplier", Op::Base, 1.0));
    near(part(&report(c(), &b), "Tiger"), 24.0, 1e-6);
    b.target.armor = 20.0;
    assert!(part(&report(c(), &b), "Tiger") < 24.0);
}
#[test]
fn pets_need_spirit() {
    let said = |b: &Build| warnings(c(), b).iter().any(|w| w.place == "Pets");
    let mut b = with_pet("Tiger");
    assert!(!said(&b));
    b.stacks.insert("Pet: Tremorsaurus".into(), 1.0);
    assert!(said(&b));
    b.extra.push(Bonus::new("Spirit", Op::Add, 100.0));
    assert!(!said(&b));
}
#[test]
fn the_export_names_the_pets() {
    let b = with_pet("Tiger");
    let r = report(c(), &b);
    let text = discord(c(), &b, &r, &analyse(c(), &b, &r)).join("\n");
    assert!(text.contains("Tiger"), "{text}");
    assert!(!text.contains("Pet: Tiger"));
}

use superior_builds::builder::{catalog::Catalog, dps::*, model::*};

fn c() -> &'static Catalog {
    Catalog::get()
}
fn near(a: f64, b: f64, off: f64) {
    assert!((a - b).abs() <= off, "{a} is not {b}");
}
fn extra(b: &mut Build, attr: &str, op: Op, v: f64) {
    b.extra.push(Bonus::new(attr, op, v));
}
/// A plain sword: 7 damage, 1.6 hits per second.
fn sword() -> Build {
    let mut b = Build::new();
    let i = c().items.iter().find(|i| i.kind == "Sword" && i.damage == Some(7.0) && i.speed == Some(1.6) && i.stats.is_empty());
    b.weapon.item = i.unwrap().id.clone();
    b
}
const CRIT: f64 = 1.025; // 5% chance for 150%

#[test]
fn an_empty_build_only_punches() {
    let r = report(c(), &Build::new());
    near(r.dps, 1.0 * 4.0 * CRIT, 0.1);
}
#[test]
fn a_sword_is_damage_times_speed_times_crit() {
    let r = report(c(), &sword());
    near(r.dps, 7.0 * 1.6 * CRIT, 0.3);
    assert_eq!(r.parts.len(), 1);
}
#[test]
fn crit_chance_above_one_rolls_again_with_less_damage() {
    near(crit_factor(0.05, 1.5), 1.025, 1e-9);
    near(crit_factor(1.0, 2.0), 2.0, 1e-9);
    // A second crit does 85% of the crit damage: 2 x 1.7, half of the time.
    near(crit_factor(1.5, 2.0), 2.0 * 0.5 + 3.4 * 0.5, 1e-9);
    near(crit_factor(0.0, 9.0), 1.0, 1e-9);
}
#[test]
fn armor_reduces_damage_and_pierce_and_shred_undo_it() {
    near(through_armor(7.0, 0.0, 0.0, 0.0), 7.0, 1e-9);
    near(through_armor(7.0, 20.0, 0.0, 0.0), 7.0 * 10.0 / 30.0, 1e-9);
    near(through_armor(40.0, 20.0, 0.0, 0.0), 40.0 * 20.0 / 40.0, 1e-9);
    near(through_armor(7.0, 20.0, 10.0, 0.5), 7.0, 1e-9);
}
#[test]
fn increased_adds_up_and_more_multiplies() {
    let mut b = sword();
    let base = report(c(), &b).dps;
    b.passives = vec![Passive { code: "VK03".into(), choice: 0 }]; // 40% more damage, 20% more speed
    near(report(c(), &b).dps / base, 1.4 * 1.2, 0.03);
}
#[test]
fn attack_speed_is_capped_at_ten_hits() {
    let mut b = sword();
    extra(&mut b, "Attack speed", Op::Add, 100.0);
    near(report(c(), &b).weapon.rate, 10.0, 1e-9);
}
#[test]
fn sharpness_and_power_add_what_the_pack_says() {
    let mut b = sword();
    b.weapon.enchants.push(Enchant { id: "minecraft:sharpness".into(), level: 5 });
    near(report(c(), &b).weapon.hit, 7.0 + 3.0, 1e-9);
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon("nomad");
    let plain = report(c(), &b).weapon.hit;
    b.weapon.enchants.push(Enchant { id: "minecraft:power".into(), level: 5 });
    near(report(c(), &b).weapon.hit / plain, 1.4, 1e-9);
}
#[test]
fn smite_waits_for_its_switch() {
    let mut b = sword();
    b.weapon.enchants.push(Enchant { id: "minecraft:smite".into(), level: 4 });
    let r = report(c(), &b);
    near(r.weapon.hit, 7.0, 1e-9);
    assert!(r.situations.iter().any(|s| s.name == "Target is undead" && !s.on));
    b.switches.insert("Target is undead".into());
    near(report(c(), &b).weapon.hit, 17.0, 1e-9);
}
#[test]
fn every_class_weapon_does_damage() {
    for k in &c().classes {
        let mut b = Build::new();
        b.weapon.parts = c().class_weapon(&k.id);
        // A Runic Conductor has no attack damage of its own, only its beam.
        let conductor = k.weapon == "Runic Conductor";
        let r = report(c(), &b);
        assert!(r.dps.is_finite() && r.dps > if conductor { 1.0 } else { 3.0 }, "{} {}", k.id, r.dps);
        assert!(r.weapon.rate > 0.05 && r.weapon.rate <= 20.0, "{} {}", k.id, r.weapon.rate);
    }
}
#[test]
fn a_technique_that_cannot_be_counted_is_listed_with_the_reason() {
    let r = report(c(), &with_skill("battlemage", "battlemage", &[]));
    assert!(r.uncounted.iter().any(|u| u.starts_with("Runic Beam: ")), "{:?}", r.uncounted);
}
fn with_skill(weapon: &str, class: &str, skills: &[&str]) -> Build {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon(weapon);
    let skills = skills.iter().map(|s| (s.to_string(), 5)).collect();
    b.classes.push(ClassPick { id: class.into(), skills, ..Default::default() });
    b
}
#[test]
fn a_sure_trigger_with_no_limit_is_not_trusted() {
    // The files leave out what limits it, so counting it on every swing would be far too much.
    let r = report(c(), &with_skill("paladin", "paladin", &["Requital"]));
    assert!(!r.parts.iter().any(|p| p.name.contains("Requital")));
    assert!(r.uncounted.iter().any(|u| u.contains("Requital")));
}
#[test]
fn button_combos_need_the_class_weapon() {
    let has = |r: &Report| r.parts.iter().any(|p| p.name.contains("Excalibur"));
    assert!(has(&report(c(), &with_skill("spellblade", "spellblade", &["Excalibur"]))));
    assert!(!has(&report(c(), &with_skill("kensei", "spellblade", &["Excalibur"]))));
}
#[test]
fn button_combos_share_one_use_per_second_and_replace_swings() {
    let one = report(c(), &with_skill("spellblade", "spellblade", &["Excalibur"]));
    let four = report(c(), &with_skill("spellblade", "spellblade", &["Excalibur", "Forlorn", "Widows Wail", "Caliburn"]));
    let combos = |r: &Report| r.parts.iter().filter(|p| p.name.contains('(')).map(|p| p.dps).sum::<f64>();
    assert!(combos(&four) <= combos(&one) * 1.6, "{} {}", combos(&four), combos(&one));
    let swings = |r: &Report| r.parts.iter().find(|p| !p.name.contains('(')).unwrap().dps;
    let mut none = with_skill("spellblade", "spellblade", &[]);
    none.classes.clear();
    assert!(swings(&one) < swings(&report(c(), &none)));
}
#[test]
fn weapon_names_read_well() {
    let name = |k: &str| report(c(), &Build { weapon: Gear { parts: c().class_weapon(k), ..Default::default() }, ..Build::new() }).weapon.name;
    assert_eq!(name("kensei"), "Diamond Katana");
    assert_eq!(name("reaper"), "Diamond Chain Blade");
    assert_eq!(name("spellblade"), "Diamond Runic Blade");
    assert_eq!(name("soulbinder"), "String Whip");
    assert_eq!(name("gunslinger"), "Diamond Six Shooter");
}
#[test]
fn a_recurve_bow_uses_its_own_draw_time() {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon("nomad");
    let w = b.weapon.parts.as_mut().unwrap();
    w.slots.get_mut("0").unwrap().material = "iron".into();
    let flex = c().material("iron").unwrap().flexibility;
    near(report(c(), &b).weapon.rate, 20.0 / (20.0 + 8.0 - 0.7 * flex), 0.02);
}
#[test]
fn spells_follow_power_level_and_school() {
    let spell = c().spells.iter().find(|s| s.id == "irons_spellbooks:fireball").unwrap();
    let mut b = Build::new();
    b.spells.push(SpellPick { id: spell.id.clone(), level: 3, hits: 1.0 });
    let f = spell.formula.as_ref().unwrap();
    let power = spell.base + spell.per * 2.0;
    let (add, share, level) = (f.add.at(3.0), f.power.at(3.0), f.level.at(3.0));
    near(report(c(), &b).spells[0].hit, add + share * power + level * 3.0, 1e-6);
    extra(&mut b, "Spell power", Op::Base, 0.5);
    extra(&mut b, "Fire spell power", Op::Base, 1.0);
    extra(&mut b, "Ice spell power", Op::Base, 1.0);
    near(report(c(), &b).spells[0].hit, add + share * power * 3.0 + level * 3.0, 1e-6);
}
fn casting(id: &str, level: u8) -> Build {
    let mut b = Build::new();
    b.spells.push(SpellPick { id: id.into(), level, hits: 1.0 });
    b
}
#[test]
fn library_spells_grow_with_level_spell_power_and_school() {
    // Lances: 14 at level 1 and 2 more per level, times spell power and school power.
    let mut b = casting("superior_lib:fire_lance", 3);
    near(report(c(), &b).spells[0].hit, 18.0, 1e-6);
    extra(&mut b, "Spell power", Op::Base, 0.5);
    extra(&mut b, "Fire spell power", Op::Base, 1.0);
    near(report(c(), &b).spells[0].hit, 54.0, 1e-6);
}
#[test]
fn blades_grow_with_school_power_alone_and_weapon_damage() {
    let mut b = casting("superior_lib:fire_blade", 2);
    let bare = report(c(), &b).spells[0].hit;
    near(bare, 4.0 + 0.4, 1e-6); // bare hands deal 1
    extra(&mut b, "Spell power", Op::Base, 1.0);
    near(report(c(), &b).spells[0].hit, bare, 1e-6);
    extra(&mut b, "Fire spell power", Op::Base, 1.0);
    near(report(c(), &b).spells[0].hit, 8.4, 1e-6);
}
#[test]
fn every_hit_of_a_cast_counts() {
    let one = report(c(), &casting("irons_spellbooks:blood_needles", 1));
    near(one.spells[0].hits, 5.0, 1e-9);
    let eruption = report(c(), &casting("superior_lib:fire_blade_eruption", 1));
    near(eruption.spells[0].hits, 2.0, 1e-9);
    near(eruption.spells[0].cast, 3.0 + 6.0, 1e-6);
    let mut twice = casting("irons_spellbooks:blood_needles", 1);
    twice.spells[0].hits = 0.5;
    near(report(c(), &twice).spells[0].hits, 2.5, 1e-9);
}
#[test]
fn echoing_strikes_repeat_part_of_the_next_attacks() {
    // Level 3: the next 5 attacks leave an echo of 75% of their damage, times spell power and school.
    let mut b = casting("superior_lib:fire_echoing_strikes", 3);
    b.weapon = sword().weapon;
    let r = report(c(), &b);
    near(r.spells[0].hits, 5.0, 1e-9);
    near(r.spells[0].cast, r.weapon.hit * 0.75 * 5.0, 1e-6);
}
#[test]
fn spells_that_never_deal_damage_are_not_called_missing() {
    let r = report(c(), &casting("irons_spellbooks:heal", 1));
    assert!(r.uncounted.iter().all(|u| !u.contains("Heal")), "{:?}", r.uncounted);
    assert!(r.no_damage.iter().any(|u| u == "Heal"), "{:?}", r.no_damage);
}
#[test]
fn nearly_every_spell_is_understood() {
    let left = c().spells.iter().filter(|s| s.formula.is_none() && s.kind.is_empty() && !s.id.contains("_beam")).count();
    assert!(left <= 50, "{left} spells are neither counted nor marked as harmless");
}
#[test]
fn cast_time_bonus_slows_down_after_the_soft_cap() {
    near(soft_cap(1.2), 1.2, 1e-9);
    near(soft_cap(1.5), 1.5, 1e-9);
    near(soft_cap(2.0), 1.75, 1e-9);
}
#[test]
fn spells_run_out_of_mana() {
    let mut b = Build::new();
    let s = c().spells.iter().find(|s| s.formula.is_some() && s.mana.unwrap_or(0.0) >= 40.0 && s.cooldown.unwrap_or(99.0) <= 25.0).unwrap();
    b.spells.push(SpellPick { id: s.id.clone(), level: 1, hits: 1.0 });
    let few = report(c(), &b).spells[0].casts;
    extra(&mut b, "Max mana", Op::Add, 100000.0);
    assert!(report(c(), &b).spells[0].casts >= few);
    extra(&mut b, "Max mana", Op::Total, -1.0);
    assert_eq!(report(c(), &b).spells[0].casts, 0);
}
#[test]
fn a_spell_without_a_formula_is_listed_as_not_counted() {
    let s = c().spells.iter().find(|s| s.formula.is_none() && s.kind.is_empty() && !s.id.contains("beam")).unwrap();
    let mut b = Build::new();
    b.spells.push(SpellPick { id: s.id.clone(), level: 1, hits: 1.0 });
    assert!(report(c(), &b).uncounted.iter().any(|u| u.contains(&s.name)));
}
#[test]
fn greater_beam_matches_the_max_damage_guide() {
    // Guide: 3,200 mana, 3.9 spell power, 6.6 lightning power gives about 50,000 per second.
    let mut b = Build::new();
    extra(&mut b, "Max mana", Op::Add, 3100.0);
    extra(&mut b, "Spell power", Op::Add, 2.9);
    extra(&mut b, "Lightning spell power", Op::Add, 5.6);
    extra(&mut b, "Mana cost reduction", Op::Add, 1.0);
    extra(&mut b, "Critical chance", Op::Add, -0.05);
    b.exploits = true; // endless beams count as one
    b.spells.push(SpellPick { id: "superior_lib:greater_lightning_beam".into(), level: 5, hits: 1.0 });
    near(report(c(), &b).dps, 3200.0 * 0.3 * 1.99 * 3.9 * 6.6, 1000.0);
}
#[test]
fn a_beam_stops_when_the_mana_is_gone() {
    let mut b = Build::new();
    b.spells.push(SpellPick { id: "superior_lib:greater_fire_beam".into(), level: 5, hits: 1.0 });
    let r = report(c(), &b);
    // A full bar lasts 3.3 seconds: 100 mana turned into damage, a few times a minute.
    assert!(r.spells[0].dps * 60.0 > 199.0 && r.spells[0].dps * 60.0 < 199.0 * 5.0, "{}", r.spells[0].dps);
}
#[test]
fn a_group_takes_more_damage_in_total() {
    let mut b = sword();
    let one = report(c(), &b).dps;
    b.target = Target::presets().into_iter().find(|t| t.count == 5).unwrap();
    b.target.armor = 0.0;
    let r = report(c(), &b);
    assert!(r.total > one * 2.0 && r.total <= one * 5.0);
}
#[test]
fn burst_counts_the_first_ten_seconds() {
    let mut b = Build::new();
    b.spells.push(SpellPick { id: "irons_spellbooks:fireball".into(), level: 3, hits: 1.0 });
    let r = report(c(), &b);
    assert!(r.burst > r.dps, "{} {}", r.burst, r.dps);
}
#[test]
fn a_spell_set_off_by_hits_adds_damage() {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon("kensei");
    let before = report(c(), &b);
    let mut p = ClassPick { id: "kensei".into(), ..Default::default() };
    p.skills.insert("Cobra".into(), 5);
    b.classes.push(p);
    extra(&mut b, "Critical chance", Op::Add, 0.5);
    let r = report(c(), &b);
    let has = c().spell("iss_magicfromtheeast:splitting_shuriken").is_some_and(|s| s.formula.is_some());
    assert_eq!(r.parts.iter().any(|p| p.name.contains("Cobra")), has);
    assert!(r.dps > before.dps);
}
#[test]
fn two_one_handed_weapons_attack_a_fifth_faster() {
    let mut b = sword();
    b.offhand = b.weapon.clone();
    near(report(c(), &b).weapon.rate, 1.6 * 1.2, 1e-6);
    near(report(c(), &b).weapon.hit, 7.0, 1e-6);
}
#[test]
fn shares_add_up_to_the_whole() {
    for k in &c().classes {
        let r = report(c(), &c().starter(&k.id).unwrap());
        let sum: f64 = r.parts.iter().map(|p| p.dps).sum();
        near(sum, r.dps, r.dps * 0.001 + 0.001);
        assert!(r.dps > 5.0 && r.dps < 1e6, "{} {}", k.id, r.dps);
        assert!(r.notes.len() >= 2);
    }
}
#[test]
fn bows_with_their_own_damage_do_that_much_per_shot() {
    let shot = |id: &str| {
        let mut b = Build::new();
        b.weapon.item = id.into();
        report(c(), &b).weapon
    };
    // Pack: 13.5 damage and half a second longer to draw; 17 damage and three quarters.
    let bow = shot("arsenal:unique_longbow_1");
    near(bow.hit, 13.5, 0.01);
    near(bow.rate, 1.0 / 1.5, 0.01);
    let crossbow = shot("arsenal:unique_heavy_crossbow_1");
    near(crossbow.hit, 17.0, 0.01);
    near(crossbow.rate, 0.5, 0.01);
}
#[test]
fn fast_shots_say_that_the_game_may_ignore_some() {
    let b = c().starter("mercenary").unwrap();
    assert!(report(c(), &b).notes.iter().any(|n| n.contains("half a second")));
    assert!(!report(c(), &sword()).notes.iter().any(|n| n.contains("half a second")));
}
#[test]
fn small_percent_affixes_read_as_percent() {
    use superior_builds::builder::{dps::written, model::Op};
    for a in ["One handed attack speed", "Two handed melee damage", "One handed attack reach", "Class ability cooldown reduction", "Horse ground speed bonus", "Parkour climbing speed", "Parkour grapple pull speed"] {
        assert!(written(a, Op::Add, 0.03).contains("3%"), "{a}: {}", written(a, Op::Add, 0.03));
    }
    assert!(!written("Bonus fortune levels", Op::Add, 2.0).contains('%'));
}
#[test]
fn critical_hits_always_come_to_an_end() {
    // On its own thread, so that an endless loop fails instead of hanging the tests.
    let (done, result) = std::sync::mpsc::channel();
    std::thread::spawn(move || done.send([crit_factor(1e300, f64::INFINITY), crit_factor(1e300, 1e300), crit_factor(f64::INFINITY, 2.0)]));
    let all = result.recv_timeout(std::time::Duration::from_secs(5)).expect("an answer in time");
    assert!(all.iter().all(|v| v.is_finite() && *v >= 1.0), "{all:?}");
}

use superior_builds::builder::{catalog::Catalog, model::*, stats::*};

fn upgrade(id: &str, rarity: &str) -> Upgrade {
    Upgrade { id: id.into(), rarity: rarity.into() }
}
fn near(a: f64, b: f64) {
    assert!((a - b).abs() < 1e-6, "{a} is not {b}");
}
fn sheet(b: &Build) -> Sheet {
    Sheet::of(Catalog::get(), b)
}
fn with(bonuses: &[(&str, Op, f64)]) -> Build {
    let mut b = Build::new();
    b.extra = bonuses.iter().map(|(a, o, v)| Bonus::new(a, *o, *v)).collect();
    b
}

#[test]
fn an_empty_character_has_the_base_values() {
    let s = sheet(&Build::new());
    near(s.value("Max health"), 20.0);
    near(s.value("Max mana"), 100.0);
    near(s.value("Attack damage"), 1.0);
    near(s.value("Attack speed"), 4.0);
    near(s.value("Critical chance"), 0.05);
    near(s.value("Critical damage"), 1.5);
    near(s.value("Spell power"), 1.0);
    near(s.value("Armor"), 0.0);
}
#[test]
fn added_then_shared_then_multiplied() {
    let b = with(&[
        ("Max health", Op::Add, 10.0),
        ("Max health", Op::Base, 0.5),
        ("Max health", Op::Base, 0.5),
        ("Max health", Op::Total, 0.1),
        ("Max health", Op::Total, 0.1),
    ]);
    near(sheet(&b).value("Max health"), 30.0 * 2.0 * 1.21);
}
#[test]
fn a_named_weapon_sets_damage_and_speed() {
    let mut b = Build::new();
    let sword = Catalog::get().items.iter().find(|i| i.category == "Weapon" && i.damage == Some(7.0) && i.speed == Some(1.6) && i.stats.is_empty()).unwrap();
    b.weapon.item = sword.id.clone();
    near(sheet(&b).value("Attack damage"), 7.0);
    near(sheet(&b).value("Attack speed"), 1.6);
}
#[test]
fn a_modular_weapon_adds_up_its_parts() {
    let c = Catalog::get();
    let mut b = Build::new();
    let part = |id: &str| Part { id: id.into(), material: "iron".into(), ..Default::default() };
    let mut handle = part("handle_normal");
    let mut guard = part("guard_normal");
    guard.slots.insert("0".into(), part("blade_katana"));
    handle.slots.insert("0".into(), guard);
    b.weapon.parts = Some(handle);
    let m = c.material("iron").unwrap();
    let s = sheet(&b);
    let from_blade = s.lines.iter().find(|l| l.bonus.attr == "Attack damage" && l.from.contains("Katana")).unwrap();
    near(from_blade.bonus.v, m.hardness * 0.6 + m.density * 0.175);
    assert!(s.value("Attack speed") < 4.0);
}
#[test]
fn armor_curios_gems_and_affixes_are_added() {
    let c = Catalog::get();
    let mut b = Build::new();
    let helmet = c.items.iter().find(|i| i.kind == "Helmet" && i.armor == 3.0 && i.stats.is_empty()).unwrap();
    b.armor[0].item = helmet.id.clone();
    near(sheet(&b).value("Armor"), 3.0);
    b.armor[0].affixes.push(upgrade("apotheosis:curios/attribute/blessed", "rare"));
    near(sheet(&b).value("Max health"), 20.0 + 4.25);
    b.roll = Roll::High;
    near(sheet(&b).value("Max health"), 25.0);
    b.weapon.item = "minecraft:diamond_sword".into();
    let before = sheet(&b).value("Attack damage");
    b.weapon.gems.push(upgrade("apotheosis:core/ballast", "mythic"));
    near(sheet(&b).value("Attack damage"), before + 7.0);
}
/// A character with this item in a curio slot.
fn wearing(slot: &str, id: &str) -> Build {
    let mut b = Build::new();
    b.curios.push(Curio { slot: slot.into(), gear: Gear { item: id.into(), ..Default::default() } });
    b
}
#[test]
fn artifacts_give_what_the_game_rules_say() {
    near(sheet(&wearing("hands", "artifacts:feral_claws")).value("Attack speed"), 4.4);
    near(sheet(&wearing("hands", "artifacts:power_glove")).value("Attack damage"), 5.0);
    near(sheet(&wearing("belt", "artifacts:crystal_heart")).value("Max health"), 30.0);
    near(sheet(&wearing("feet", "artifacts:steadfast_spikes")).value("Knockback resistance"), 1.0);
}
#[test]
fn elemental_curios_give_what_their_code_says() {
    let s = sheet(&wearing("hands", "roacw:elemental_gauntlet"));
    near(s.value("Attack damage"), 6.0);
    near(s.value("Attack speed"), 4.6);
    near(s.value("Critical chance"), 0.0575);
    let s = sheet(&wearing("back", "roacw:elemental_quiver"));
    near(s.value("Arrow damage"), 1.3);
    near(s.value("Draw speed"), 1.5);
}
#[test]
fn armor_worn_on_the_back_gives_no_armor() {
    let id = "alexsmobs:tarantula_hawk_elytra";
    near(sheet(&wearing("back", id)).value("Armor"), 0.0);
    let mut b = Build::new();
    b.armor[1].item = id.into();
    near(sheet(&b).value("Armor"), 3.0);
}
#[test]
fn gems_use_the_row_for_the_kind_of_gear() {
    let mut b = Build::new();
    b.armor[1].item = Catalog::get().items.iter().find(|i| i.kind == "Chestplate" && i.stats.is_empty()).unwrap().id.clone();
    b.armor[1].gems.push(upgrade("apotheosis:core/ballast", "mythic"));
    let s = sheet(&b);
    near(s.value("Attack damage"), 1.0);
    assert!(s.value("Knockback resistance") > 0.4);
}
#[test]
fn core_stats_raise_what_the_pack_says() {
    let s = sheet(&with(&[("Strength", Op::Add, 40.0), ("Intelligence", Op::Add, 32.0)]));
    near(s.value("Attack damage"), 1.0 * 1.2);
    near(s.value("Max health"), 24.0);
    near(s.value("Critical damage"), 1.5 * 1.1);
    near(s.value("Max mana"), 164.0);
    near(s.value("Spell power"), 1.15);
}
#[test]
fn passives_count_their_choice_and_small_nodes_their_number() {
    let c = Catalog::get();
    let node = c.passives.iter().find(|n| n.choices.len() > 1 && n.choices[1].op == Op::Base).unwrap();
    let mut b = Build::new();
    b.passives.push(Passive { code: node.code.clone(), choice: 1 });
    assert!(sheet(&b).lines.iter().any(|l| l.bonus.attr == node.choices[1].attr && l.bonus.v == node.choices[1].v));
    b.small.insert("warlock_1_increased_spell_power".into(), 10);
    b.passives.clear();
    near(sheet(&b).value("Spell power"), 1.1);
}
#[test]
fn small_nodes_stop_at_the_number_in_the_tree() {
    let mut b = Build::new();
    b.small.insert("warlock_1_increased_spell_power".into(), 5000);
    near(sheet(&b).value("Spell power"), 1.91);
}
#[test]
fn skill_effects_follow_rank_choice_and_situation() {
    let mut b = Build::new();
    let mut p = ClassPick { id: "berserker".into(), ..Default::default() };
    p.skills.insert("Jörmungandr".into(), 5);
    b.classes.push(p);
    b.stacks.insert("Bloodlust".into(), 100.0);
    assert!(sheet(&b).effects.iter().all(|e| !e.active), "Týr is not chosen yet");
    b.classes[0].picks.insert("Jörmungandr|Týr".into());
    let s = sheet(&b);
    let e = s.effects.iter().find(|e| e.kind == "increased").unwrap();
    assert!(e.active);
    near(e.v, 0.25);
}
#[test]
fn a_situation_only_counts_when_switched_on() {
    let c = Catalog::get();
    let (class, skill, when) = c
        .classes
        .iter()
        .flat_map(|k| k.skills.iter().map(move |s| (k, s)))
        .find_map(|(k, s)| {
            let e = s.effects.iter().find(|e| ["increased", "more"].contains(&e.kind.as_str()) && e.when.starts_with("Target has") && !e.when.contains(", ") && e.perk.is_empty() && e.stack.is_empty() && !e.linked)?;
            Some((k.id.clone(), s.name.clone(), e.when.clone()))
        })
        .unwrap();
    let mut b = Build::new();
    let mut p = ClassPick { id: class, ..Default::default() };
    p.skills.insert(skill, 5);
    b.classes.push(p);
    assert!(sheet(&b).effects.iter().filter(|e| e.when == when).all(|e| !e.active));
    b.switches.insert(when.clone());
    assert!(sheet(&b).effects.iter().filter(|e| e.when == when).all(|e| e.active));
}
#[test]
fn a_not_condition_holds_until_its_situation_is_switched_on() {
    let mut b = Build::new();
    b.passives.push(Passive { code: "CRK10".into(), choice: 0 });
    let active = |b: &Build| sheet(b).effects.iter().filter(|e| e.active).map(|e| e.v).collect::<Vec<_>>();
    assert_eq!(active(&b), [-1.0]);
    b.switches.insert("Target has your Mark".into());
    assert_eq!(active(&b), [1.0]);
}
#[test]
fn vague_situations_are_named_after_their_source() {
    let c = Catalog::get();
    for k in &c.classes {
        let mut b = Build::new();
        let skills = k.skills.iter().map(|s| (s.name.clone(), 5)).collect();
        b.classes.push(ClassPick { id: k.id.clone(), skills, ..Default::default() });
        for e in sheet(&b).effects {
            assert!(!["While active", "Primed hit", "From the ability", "Special shot"].contains(&e.when.as_str()), "{}", e.from);
        }
    }
}
#[test]
fn a_vague_not_condition_keeps_its_meaning() {
    assert_eq!(name_situation("Oath", "Not: while active"), "Not: Oath: while active");
    assert_eq!(name_situation("Oath", "While active"), "Oath: While active");
    assert_eq!(name_situation("Oath", "Target has Rend"), "Target has Rend");
}
#[test]
fn pet_bonuses_do_not_raise_the_player() {
    let mut b = Build::new();
    b.passives.push(Passive { code: "BK01".into(), choice: 0 });
    near(sheet(&b).value("Max health"), 20.0);
}
#[test]
fn every_attribute_a_checked_passive_names_is_known() {
    let c = Catalog::get();
    for n in &c.passives {
        for s in &n.stats {
            let small = || c.small.iter().any(|n| n.attr == s.attr);
            assert!(BASES.iter().any(|(a, _)| *a == s.attr) || small() || s.attr.ends_with("spell power") || s.attr == "Spell resist", "{} {}", n.code, s.attr);
        }
    }
}
#[test]
fn things_without_numbers_are_listed() {
    let c = Catalog::get();
    let mut b = Build::new();
    let i = c.items.iter().find(|i| i.category == "Curio" && !i.has_numbers()).unwrap();
    b.curios[0].gear.item = i.id.clone();
    b.elixirs.push("coolant_elixir".into());
    let s = sheet(&b);
    assert!(s.uncounted.iter().any(|u| u.contains(&i.name)));
    assert!(s.uncounted.iter().any(|u| u.contains("Coolant Elixir")));
}
#[test]
fn unknown_ids_do_not_break_anything() {
    let mut b = Build::new();
    b.weapon.item = "nope:nope".into();
    b.classes.push(ClassPick { id: "nope".into(), ..Default::default() });
    b.passives.push(Passive { code: "XX".into(), choice: 9 });
    b.weapon.gems.push(upgrade("x", "y"));
    b.weapon.parts = Some(Part { id: "zz".into(), ..Default::default() });
    near(sheet(&b).value("Attack damage"), 1.0);
}
#[test]
fn affixes_for_one_and_two_hands_are_counted() {
    let c = Catalog::get();
    for (id, attr) in [("nimblehanded", "One handed attack speed"), ("relentless", "Two handed attack speed"), ("dueling", "One handed melee damage"), ("brutal", "Two handed melee damage")] {
        let id = format!("superior_equipment:equipment/attribute/{id}");
        assert!(c.affixes.iter().any(|a| a.id == id), "{id} is missing");
        let mut b = Build::new();
        b.armor[1].item = c.items.iter().find(|i| i.kind == "Chestplate").unwrap().id.clone();
        b.armor[1].affixes.push(upgrade(&id, "ancient"));
        let v = sheet(&b).value(attr);
        assert!(v > 1.03 && v < 1.11, "{attr} is {v}");
    }
}
#[test]
fn an_ability_that_boosts_its_own_hits_says_so() {
    assert_eq!(name_situation("Perfect Edge", "From the ability"), "Perfect Edge: on its own hits");
}

//! What a weapon does on its own button, and how fast weapons are thrown.
use superior_builds::builder::{catalog::Catalog, dps::*, model::*};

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
fn workshop(head: &str) -> Option<Part> {
    c().weapons().into_iter().find(|w| w.id == format!("modular:{head}")).map(|w| w.part)
}
fn mastered(mut b: Build, level: f64) -> Build {
    b.stacks.insert("Weapon mastery level".into(), level);
    b
}
fn part(r: &Report, name: &str) -> f64 {
    r.parts.iter().find(|p| p.name == name).map_or(0.0, |p| p.dps)
}

#[test]
fn every_technique_belongs_to_a_known_part_and_uses_known_attacks() {
    let masteries: Vec<&str> = c().classes.iter().flat_map(|k| k.mastery.iter().flatten().map(|m| m.name.as_str())).collect();
    for (id, all) in &c().techniques {
        assert!(c().parts.contains_key(id), "{id}");
        for t in all {
            assert!(t.spell.is_empty() || c().spell(&t.spell).is_some_and(|s| s.formula.is_some()), "{}: {}", t.name, t.spell);
            assert!(t.strikes.iter().all(|s| c().strikes.contains_key(s)), "{}: {:?}", t.name, t.strikes);
            assert!(t.echoes.iter().all(|e| masteries.contains(&e.as_str())), "{}: {:?}", t.name, t.echoes);
        }
    }
}
#[test]
fn every_class_technique_is_explained() {
    for k in &c().classes {
        let mut b = holding(&k.id);
        b.classes.push(ClassPick { id: k.id.clone(), ..Default::default() });
        let r = report(c(), &b);
        for (name, _) in &k.techniques {
            let known = r.parts.iter().any(|p| &p.name == name)
                || r.uncounted.iter().chain(&r.no_damage).chain(&r.notes).any(|u| u.contains(name))
                || r.weapon.kind == "thrown"
                || r.stacks.iter().any(|s| s.name.ends_with("per minute"))
                || r.situations.iter().any(|s| s.from.contains(name));
            assert!(known, "{}: {name}", k.id);
        }
    }
}
#[test]
fn a_mastered_weapon_is_the_default_and_the_level_can_be_changed() {
    let r = report(c(), &holding("pirate"));
    let level = r.stacks.iter().find(|s| s.name == "Weapon mastery level").unwrap();
    assert_eq!((level.value, level.average), (10.0, Some(10.0)));
    assert!(report(c(), &mastered(holding("pirate"), 0.0)).dps < r.dps);
    // The game stops at ten.
    assert_eq!(report(c(), &mastered(holding("pirate"), 99.0)).dps, r.dps);
    // Without a technique there is nothing to ask for.
    assert!(!report(c(), &Build::new()).stacks.iter().any(|s| s.name == "Weapon mastery level"));
}
#[test]
fn every_fourth_cutlass_attack_is_a_finishing_thrust() {
    let r = report(c(), &mastered(holding("pirate"), 0.0));
    let (hit, rate) = (r.weapon.hit, r.weapon.rate);
    near(part(&r, "Finishing Thrust"), rate / 4.0 * hit * 1.25 * crit_factor(r.weapon.crit_chance + 0.05, r.weapon.crit_damage), 1e-6);
    let swings = r.dps - part(&r, "Finishing Thrust");
    near(swings, rate * 0.75 * hit * crit_factor(r.weapon.crit_chance, r.weapon.crit_damage), 1e-6);
}
#[test]
fn a_technique_takes_the_place_of_swings_for_as_long_as_it_lasts() {
    // Heavenfall: 2.85 times a hit in 1.5 seconds, every 13 seconds after that.
    let b = holding("berserker");
    let mut z = b.clone();
    z.weapon.parts = workshop("blade_zweihaender");
    let r = report(c(), &z);
    let swing = r.weapon.hit * crit_factor(r.weapon.crit_chance, r.weapon.crit_damage);
    if 2.85 > r.weapon.rate * 1.5 {
        near(part(&r, "Heavenfall"), 2.85 * swing / 14.5, 1e-6);
        near(r.dps, 2.85 * swing / 14.5 + swing * r.weapon.rate * (1.0 - 1.5 / 14.5), 1e-6);
    } else {
        assert!(r.notes.iter().any(|n| n.contains("Heavenfall")));
    }
}
#[test]
fn a_technique_weaker_than_plain_attacks_is_left_out_with_a_note() {
    for k in &c().classes {
        let r = report(c(), &holding(&k.id));
        let plain = r.weapon.hit * crit_factor(r.weapon.crit_chance, r.weapon.crit_damage) * r.weapon.rate;
        assert!(r.dps >= plain * 0.999, "{}: {} below {plain}", k.id, r.dps);
    }
    let r = report(c(), &holding("vampire"));
    assert_eq!(part(&r, "Eviscerate"), 0.0);
    assert!(r.notes.iter().any(|n| n.contains("Eviscerate")), "{:?}", r.notes);
}
#[test]
fn spell_techniques_grow_with_spell_power_and_mastery() {
    let b = holding("juggernaut");
    let low = part(&report(c(), &mastered(b.clone(), 0.0)), "Pulverize");
    let r = report(c(), &b);
    assert!(part(&r, "Pulverize") > low, "{} {low}", part(&r, "Pulverize"));
    let mut strong = b;
    strong.extra.push(Bonus::new("Spell power", Op::Base, 1.0));
    // Six of its damage does not grow.
    let ratio = part(&report(c(), &strong), "Pulverize") / part(&r, "Pulverize");
    assert!(ratio > 1.7 && ratio < 2.0, "{ratio}");
}
#[test]
fn a_primed_trident_adds_electric_rain_to_the_throws() {
    let r = report(c(), &holding("stormborn"));
    assert!(part(&r, "Trident Storm Charge") > 0.0 && part(&r, "Trident Storm Surge") > 0.0, "{:?}", r.parts);
    // The surge needs the last level.
    assert_eq!(part(&report(c(), &mastered(holding("stormborn"), 9.0)), "Trident Storm Surge"), 0.0);
}
#[test]
fn the_whirling_blade_spins_while_there_is_mana() {
    let b = holding("paladin");
    let r = report(c(), &b);
    let mut deep = b.clone();
    deep.extra.push(Bonus::new("Mana regen", Op::Base, 5.0));
    let more = report(c(), &deep);
    assert!(part(&r, "Whirling Blade") > 0.0, "{:?}", r.parts);
    assert!(part(&more, "Whirling Blade") > part(&r, "Whirling Blade"));
    // Mana spent on spells cannot spin the blade.
    let mut b = b;
    b.extra.push(Bonus::new("Spell power", Op::Base, 50.0));
    let free = part(&report(c(), &b), "Whirling Blade");
    b.spells.push(SpellPick { id: "irons_spellbooks:fireball".into(), level: 1, hits: 1.0 });
    let busy = report(c(), &b);
    assert!(part(&busy, "Whirling Blade") < free, "{free} {:?}", busy.parts);
}
#[test]
fn chains_last_as_long_as_the_player_says() {
    let mut b = holding("monk");
    let r = report(c(), &b);
    assert!(r.stacks.iter().any(|s| s.name == "Timed hits per chain" && s.average == Some(5.0)));
    b.stacks.insert("Timed hits per chain".into(), 0.0);
    assert_eq!(part(&report(c(), &b), "Harmony Strike"), 0.0);
}
#[test]
fn crouching_and_missing_health_are_up_to_the_player() {
    let mut b = holding("nomad");
    let before = report(c(), &b);
    assert_eq!(part(&before, "Crouching Volley"), 0.0);
    assert!(before.situations.iter().any(|s| s.name == "Crouching" && !s.on));
    b.switches.insert("Crouching".into());
    near(report(c(), &b).dps, before.dps * 1.5, before.dps * 0.01);

    let mut b = holding("berserker");
    b.weapon.parts = workshop("blade_battleaxe");
    let full = report(c(), &b);
    b.stacks.insert("Missing health (percent)".into(), 80.0);
    assert!(report(c(), &b).dps > full.dps);
}
#[test]
fn weapons_are_thrown_as_fast_as_the_code_allows() {
    // Eleven ticks from raising a weapon to letting go of it.
    let mut b = Build::new();
    b.weapon.parts = workshop("axe_throwing");
    let swung = report(c(), &b);
    assert_eq!(swung.weapon.kind, "melee");
    assert!(swung.situations.iter().any(|s| s.name == "Throwing instead of swinging" && !s.on));
    assert!(swung.notes.iter().any(|n| n.contains("counted as swung")));
    b.switches.insert("Throwing instead of swinging".into());
    let r = report(c(), &b);
    assert_eq!(r.weapon.kind, "thrown");
    near(r.weapon.rate, 20.0 / 11.0, 1e-3);
    // The damage of the throw is the weapon's projectile damage: 5 + floor(cube root) - density.
    assert!(r.weapon.hit > 3.0 && r.weapon.hit != swung.weapon.hit, "{}", r.weapon.hit);
    // Three shurikens for every tightened throw, and mastery shortens the wait.
    let r = report(c(), &holding("shinobi"));
    assert!(r.weapon.rate > 1.5 && r.weapon.rate <= 3.0 / 1.2 + 1e-9, "{}", r.weapon.rate);
    assert!(report(c(), &mastered(holding("shinobi"), 0.0)).weapon.rate < r.weapon.rate);
    assert!(!r.notes.iter().any(|n| n.contains("assumption") && n.contains("Thrown")));
}
#[test]
fn masteries_that_repeat_a_technique_count_with_it() {
    let echoed = |class: &str, mastery: &str| {
        let k = c().class(class).unwrap();
        let mut b = holding(class);
        let mut p = ClassPick { id: class.into(), mastery: vec![0; k.mastery.len()], ..Default::default() };
        for (n, tier) in k.mastery.iter().enumerate() {
            if let Some(o) = tier.iter().position(|m| m.name == mastery) {
                p.mastery[n] = o as u8 + 1;
            }
        }
        b.classes.push(p);
        report(c(), &b)
    };
    let r = echoed("juggernaut", "Boulder Aftershock");
    near(part(&r, "Echo (Boulder Aftershock)"), part(&r, "Pulverize") * 0.4, 1e-6);
    let r = echoed("trickster", "Shadow Echo");
    near(part(&r, "Echo (Shadow Echo)"), part(&r, "Death Sentence") * 0.4, 1e-6);
    assert!(!r.uncounted.iter().any(|u| u.contains("Shadow Echo")), "{:?}", r.uncounted);
}

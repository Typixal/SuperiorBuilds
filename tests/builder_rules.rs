use superior_builds::builder::{analysis::*, catalog::Catalog, dps::report, model::*, rules::*};

fn c() -> &'static Catalog {
    Catalog::get()
}
fn class(id: &str, skills: &[(&str, u8)]) -> ClassPick {
    ClassPick { id: id.into(), skills: skills.iter().map(|(s, r)| (s.to_string(), *r)).collect(), ..Default::default() }
}
fn said(b: &Build, text: &str) -> bool {
    warnings(c(), b).iter().any(|w| w.text.contains(text))
}

#[test]
fn a_new_build_has_nothing_to_warn_about() {
    assert_eq!(warnings(c(), &Build::new()).len(), 0);
}
#[test]
fn ranks_cost_one_two_three_three_three() {
    let mut b = Build::new();
    b.classes.push(class("kensei", &[("Viper", 5), ("Boa", 2)]));
    assert_eq!(cost(&b).skills, 12 + 3);
}
#[test]
fn more_classes_cost_points_and_power() {
    let mut b = Build::new();
    for id in ["kensei", "berserker", "bloodripper", "shaman"] {
        b.classes.push(class(id, &[]));
    }
    let k = cost(&b);
    assert_eq!((k.classes, k.power), (5 + 10 + 10, 5));
}
#[test]
fn a_skill_without_its_requirement_is_named() {
    let mut b = Build::new();
    b.classes.push(class("kensei", &[("Boa", 1)]));
    assert!(said(&b, "Boa needs Viper"));
    b.classes[0].skills.insert("Viper".into(), 1);
    assert!(!said(&b, "Boa needs"));
}
#[test]
fn a_missing_choice_is_named() {
    let mut b = Build::new();
    b.classes.push(class("berserker", &[("Jörmungandr", 1)]));
    assert!(said(&b, "Jörmungandr: pick Heimdall or Týr"));
    b.classes[0].picks.insert("Jörmungandr|Týr".into());
    assert!(!said(&b, "pick Heimdall"));
}
#[test]
fn locked_classes_are_labelled() {
    for id in ["gunslinger", "paladin", "soulbinder", "reaper", "warmonger", "pirate"] {
        let mut b = Build::new();
        b.classes.push(class(id, &[]));
        assert_eq!(said(&b, "not open to everyone"), !c().class(id).unwrap().lock.is_empty(), "{id}");
    }
}
#[test]
fn a_two_handed_weapon_does_not_go_with_an_offhand() {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon("paladin");
    b.offhand.item = "minecraft:shield".into();
    assert!(said(&b, "two hands"));
}
#[test]
fn extra_curio_slots_are_marked() {
    let mut b = Build::new();
    b.curios.push(Curio { slot: "ring".into(), ..Default::default() });
    assert!(said(&b, "1 Ring slot more than the pack gives"));
}
#[test]
fn an_item_in_the_wrong_slot_is_marked() {
    let mut b = Build::new();
    let ring = c().items.iter().find(|i| i.slots == ["ring"]).unwrap();
    b.curios.iter_mut().find(|k| k.slot == "belt").unwrap().gear.item = ring.id.clone();
    assert!(said(&b, "does not go in a Belt slot"));
    let mut b = Build::new();
    b.armor[0].item = c().items.iter().find(|i| i.kind == "Boots").unwrap().id.clone();
    assert!(said(&b, "is not a Helmet"));
}
#[test]
fn nodes_that_exclude_each_other_are_marked() {
    let n = c().passives.iter().find(|n| !n.conflicts.is_empty()).unwrap();
    let mut b = Build::new();
    b.passives = vec![Passive { code: n.code.clone(), choice: 0 }, Passive { code: n.conflicts[0].clone(), choice: 0 }];
    assert!(said(&b, "cannot be taken together"));
}
#[test]
fn upgrades_that_do_not_fit_are_marked() {
    let mut b = Build::new();
    b.armor[0].item = c().items.iter().find(|i| i.kind == "Helmet").unwrap().id.clone();
    b.armor[0].affixes.push(Upgrade { id: "superior_equipment:equipment/attribute/acrobatic".into(), rarity: "rare".into() });
    assert!(said(&b, "Acrobatic does not go on"));
    b.weapon.item = "minecraft:diamond_sword".into();
    b.weapon.enchants = vec![Enchant { id: "minecraft:sharpness".into(), level: 99 }, Enchant { id: "minecraft:smite".into(), level: 1 }];
    assert!(said(&b, "Sharpness only goes up to 9"));
    assert!(said(&b, "Sharpness and Smite"));
}
#[test]
fn a_material_that_does_not_fit_a_part_is_marked() {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon("kensei");
    assert_eq!(warnings(c(), &b).len(), 0);
    b.weapon.parts.as_mut().unwrap().material = "white_wool".into();
    assert!(said(&b, "cannot be made of"));
}
#[test]
fn starting_builds_only_have_mild_warnings() {
    for k in &c().classes {
        for w in warnings(c(), &c().starter(&k.id).unwrap()) {
            let ok = ["more than the pack gives", "not open to everyone", "does not go", "pick ", "first get one"];
            assert!(ok.iter().any(|t| w.text.contains(t)), "{}: {}", k.id, w.text);
        }
    }
}
#[test]
fn exploits_are_held_back_unless_switched_on() {
    let mut b = Build::new();
    b.extra = vec![Bonus::new("Mana cost reduction", Op::Add, 1.0), Bonus::new("Max mana", Op::Add, 2000.0)];
    b.spells.push(SpellPick { id: "superior_lib:greater_fire_beam".into(), level: 5, hits: 1.0 });
    let held = report(c(), &b);
    assert!(held.notes.iter().any(|n| n.contains("Exploits are off")));
    b.exploits = true;
    let free = report(c(), &b);
    assert!(free.dps > held.dps * 1.1, "{} {}", free.dps, held.dps);
    assert!(free.notes.iter().any(|n| n.contains("Exploits are on")));
}
#[test]
fn stacked_copies_of_one_gem_need_the_exploit_switch() {
    let mut b = Build::new();
    b.weapon.item = "minecraft:diamond_sword".into();
    let gem = Upgrade { id: "apotheosis:core/ballast".into(), rarity: "mythic".into() };
    b.weapon.gems = vec![gem.clone(), gem.clone(), gem];
    let one = report(c(), &b).weapon.hit;
    b.exploits = true;
    assert_eq!(report(c(), &b).weapon.hit - one, 14.0);
}

fn view(b: &Build) -> Analysis {
    analyse(c(), b, &report(c(), b))
}
#[test]
fn a_shared_mechanic_is_reported() {
    let b = c().starter("bloodripper").unwrap();
    let mut b2 = b.clone();
    if !b2.classes.iter().any(|k| k.id == "berserker") {
        b2.classes.push(class("berserker", &[("Jörmungandr", 5), ("Hati", 3), ("Ragnarök", 5), ("Einherjar", 5)]));
    }
    let v = view(&b2);
    assert!(v.synergies.iter().any(|s| s.name == "Bleeding" && !s.makers.is_empty() && !s.users.is_empty()));
}
#[test]
fn a_mechanic_nothing_starts_is_a_gap() {
    let k = &c().classes.iter().find(|k| k.id == "berserker").unwrap().id;
    let mut b = Build::new();
    let needs = c().mechanics.iter().find(|m| m.name == "Bleeding").unwrap().users.iter().find(|(id, _)| id == k).unwrap();
    b.classes.push(ClassPick { id: k.clone(), skills: needs.1.iter().map(|s| (s.clone(), 3)).collect(), ..Default::default() });
    assert!(view(&b).weaknesses.iter().any(|w| w.contains("Bleeding")));
}
#[test]
fn sentences_agree_with_how_many_skills_they_name() {
    let v = view(&c().starter("kensei").unwrap());
    assert!(v.weaknesses.iter().any(|w| w.contains("Boa (Kensei) and Hydra (Kensei) need Touch of Divinity")), "{:?}", v.weaknesses);
    for k in &c().classes {
        let v = view(&c().starter(&k.id).unwrap());
        for t in v.strengths.iter().chain(&v.weaknesses) {
            for bad in [" more needs", " more starts it", " more gains from", " more goes unused"] {
                assert!(!t.contains(bad), "{t}");
            }
        }
    }
}
#[test]
fn a_build_that_cannot_heal_says_so() {
    let mut b = Build::new();
    b.weapon.item = "minecraft:diamond_sword".into();
    assert!(view(&b).weaknesses.iter().any(|w| w.to_lowercase().contains("heal")));
    b.extra.push(Bonus::new("Life steal", Op::Add, 0.2));
    let v = view(&b);
    assert!(!v.weaknesses.iter().any(|w| w.contains("Nothing here heals")));
    assert!(v.strengths.iter().any(|w| w.contains("Life steal")));
}
#[test]
fn wasted_stats_are_pointed_out() {
    let mut b = Build::new();
    b.weapon.item = "minecraft:diamond_sword".into();
    b.extra.push(Bonus::new("Spell power", Op::Base, 1.0));
    assert!(view(&b).weaknesses.iter().any(|w| w.contains("Spell power")));
}
#[test]
fn every_rating_is_between_zero_and_five() {
    for k in &c().classes {
        let v = view(&c().starter(&k.id).unwrap());
        assert!(v.ratings.len() >= 5);
        for r in &v.ratings {
            assert!((0.0..=5.0).contains(&r.score) && !r.why.is_empty(), "{} {}", k.id, r.name);
        }
        assert!(!v.strengths.is_empty() && !v.weaknesses.is_empty(), "{}", k.id);
    }
}
#[test]
fn a_full_armor_set_is_named() {
    let set = &c().sets[0];
    let mut b = Build::new();
    for (g, id) in b.armor.iter_mut().zip(&set.items) {
        g.item = id.clone();
    }
    assert!(view(&b).strengths.iter().any(|s| s.contains(&set.why)));
}
#[test]
fn every_combo_in_the_library_loads_as_a_build() {
    let all = combos(c());
    assert!(all.len() >= 5 + 25);
    for (n, k) in all.iter().enumerate() {
        assert!(!k.name.is_empty() && !k.why.is_empty() && (k.classes.len() >= 2 || k.kind == "Guide build"), "{}", k.name);
        assert!(!k.strengths.is_empty() && !k.weaknesses.is_empty(), "{}", k.name);
        let b = combo_build(c(), n).unwrap();
        for id in &k.classes {
            assert!(b.classes.iter().any(|p| &p.id == id), "{} {id}", k.name);
        }
        assert!(report(c(), &b).dps > 0.0);
    }
    assert!(combo_build(c(), 9999).is_none());
}
#[test]
fn a_katana_takes_two_hands() {
    for class in ["kensei", "spellblade"] {
        let mut b = Build::new();
        b.weapon.parts = c().class_weapon(class);
        b.offhand.item = "minecraft:iron_sword".into();
        assert!(said(&b, "two hands"), "{class}");
    }
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon("shaman");
    b.offhand.item = "minecraft:iron_sword".into();
    assert!(!said(&b, "two hands"));
}
#[test]
fn affixes_that_raise_the_same_stat_the_same_way_are_marked() {
    let all = &c().affixes;
    let same = |a: &superior_builds::builder::catalog::Affix, b: &superior_builds::builder::catalog::Affix| a.id != b.id && a.attr == b.attr && a.op == b.op;
    let (a, z) = all.iter().find_map(|a| all.iter().find(|z| same(a, z)).map(|z| (a, z))).unwrap();
    let other = all.iter().find(|o| o.attr != a.attr).unwrap();
    let wearing = |ids: [&str; 2]| {
        let mut b = Build::new();
        b.armor[0].item = c().items.iter().find(|i| i.kind == "Helmet").unwrap().id.clone();
        b.armor[0].affixes = ids.iter().map(|i| Upgrade { id: i.to_string(), rarity: "rare".into() }).collect();
        b
    };
    assert!(said(&wearing([&a.id, &z.id]), "raise the same stat"));
    assert!(!said(&wearing([&a.id, &other.id]), "raise the same stat"));
}
#[test]
fn ratings_come_in_halves() {
    for n in 0..combos(c()).len() {
        for r in view(&combo_build(c(), n).unwrap()).ratings {
            assert_eq!((r.score * 2.0).fract(), 0.0, "build {n}, {}: {}", r.name, r.score);
        }
    }
}
/// The class build of a class without its other classes.
fn alone(class: &str) -> Build {
    let n = combos(c()).iter().position(|k| k.kind == "Class build" && k.classes[0] == class).unwrap();
    let mut b = combo_build(c(), n).unwrap();
    b.classes.truncate(1);
    b
}
fn rated(b: &Build, name: &str) -> f64 {
    view(b).ratings.into_iter().find(|r| r.name == name).unwrap().score
}
#[test]
fn thrown_weapons_reach_far_and_a_scythe_does_not() {
    for class in ["stormborn", "berserker", "shinobi", "nomad", "battlemage", "runeweaver"] {
        assert!(rated(&alone(class), "Range") >= 3.5, "{class}");
    }
    for class in ["conjurer", "kensei", "reaper", "vampire", "monk"] {
        assert_eq!(rated(&alone(class), "Range"), 1.5, "{class}");
    }
}
#[test]
fn a_class_that_the_pack_calls_mobile_moves_well() {
    // Disciple has the tag too, but only its Lesser Speed moves it.
    for k in c().classes.iter().filter(|k| k.tags.contains("Mobile") && k.id != "disciple") {
        assert!(rated(&alone(&k.id), "Mobility") >= 2.0, "{}: {}", k.name, rated(&alone(&k.id), "Mobility"));
    }
}
#[test]
fn a_higher_rank_never_lowers_mobility_or_control() {
    for k in &c().classes {
        let mut b = alone(&k.id);
        for skill in &k.skills {
            let scores = |b: &Build| ["Mobility", "Control"].map(|n| rated(b, n));
            b.classes[0].skills.insert(skill.name.clone(), 1);
            let low = scores(&b);
            b.classes[0].skills.insert(skill.name.clone(), 5);
            let high = scores(&b);
            assert!(low.iter().zip(high).all(|(l, h)| *l <= h), "{} {}: {low:?} {high:?}", k.name, skill.name);
        }
    }
}
#[test]
fn control_counts_how_long_enemies_are_held() {
    let with = |skill: &str, rank: u8| {
        let mut b = alone("stormborn");
        b.classes[0].skills.clear();
        b.classes[0].picks = ["Maelstrom|Frost".to_string()].into();
        b.classes[0].skills.insert(skill.into(), rank);
        rated(&b, "Control")
    };
    // Frozen for 10s with a chance of 15% is almost always on; 3% of damage against frozen enemies holds nobody.
    assert!(with("Maelstrom", 5) >= 4.0 && with("Maelstrom", 1) < with("Maelstrom", 5));
    assert_eq!(with("Jetstream", 5), 0.0);
}
#[test]
fn a_rating_that_names_a_skill_is_never_zero() {
    for k in &c().classes {
        if k.id == "paladin" {
            continue;
        }
        let mut b = alone(&k.id);
        b.weapon.gems.clear();
        for rank in 1..=5 {
            b.classes[0].skills.values_mut().for_each(|r| *r = rank);
            for r in view(&b).ratings.iter().filter(|r| ["Healing", "Mobility", "Control"].contains(&r.name.as_str())) {
                let named = k.skills.iter().any(|s| r.why.contains(&s.name));
                assert!(!named || r.score >= 0.5, "{} at rank {rank}: {} {} ({})", k.id, r.name, r.score, r.why);
            }
        }
    }
}

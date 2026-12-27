use superior_builds::builder::{catalog::*, expr::eval, model::*};
use superior_builds::builder::strengths::tries;

fn m(h: f64, d: f64, f: f64) -> impl Fn(&str) -> f64 {
    move |v| match v {
        "material.hardness" => h,
        "material.density" => d,
        "material.flexibility" => f,
        _ => 0.0,
    }
}

#[test]
fn part_formulas_follow_the_usual_order() {
    assert_eq!(eval("1 + 2 * 3", &m(0., 0., 0.)), Some(7.0));
    assert_eq!(eval("[material.hardness]*0.6+[material.density]*0.175", &m(10., 4., 0.)), Some(6.7));
    assert_eq!(eval("-2.5", &m(0., 0., 0.)), Some(-2.5));
    assert_eq!(eval("20/(20-(-0.6))-1", &m(0., 0., 0.)).map(|v| (v * 1000.0).round()), Some(-29.0));
}
#[test]
fn part_formulas_know_min_max_floor_and_powers() {
    assert_eq!(eval("min(max([material.hardness], 2), 20)", &m(50., 0., 0.)), Some(20.0));
    assert_eq!(eval("floor(8^(1/3)+0.5) + 5", &m(0., 0., 0.)), Some(7.0));
}
#[test]
fn roots_of_negative_numbers_count_as_nothing() {
    assert_eq!(eval("(2-6)^(1/5) + 1", &m(0., 0., 0.)), Some(1.0));
}
#[test]
fn partner_classes_in_a_starter_get_the_skills_their_text_names() {
    let b = Catalog::get().starter("kensei").unwrap();
    let berserker = b.classes.iter().find(|c| c.id == "berserker").unwrap();
    assert!(berserker.skills.keys().any(|s| s.starts_with("J")), "Fimbulwinter is a perk of its first skill");
}
#[test]
fn a_leading_plus_is_allowed() {
    assert_eq!(eval("+0.5+1", &m(0., 0., 0.)), Some(1.5));
}
#[test]
fn a_broken_formula_gives_nothing() {
    for s in ["", "1 +", "(2", "oops(1)", "1 2"] {
        assert_eq!(eval(s, &m(0., 0., 0.)), None, "{s}");
    }
}
#[test]
fn every_part_formula_in_the_data_can_be_read() {
    let c = Catalog::get();
    let v = |_: &str| 5.0;
    for (id, p) in &c.parts {
        for (stat, _, e) in &p.attrs {
            assert!(eval(e, &v).is_some_and(f64::is_finite), "{id} {stat}: {e}");
        }
        for e in p.fire.values().flat_map(|f| f.values()) {
            if let Some(e) = e.as_str().filter(|e| e.contains('[')) {
                assert!(eval(e, &v).is_some_and(f64::is_finite), "{id}: {e}");
            }
        }
    }
}
#[test]
fn catalog_holds_everything_the_builder_offers() {
    let c = Catalog::get();
    assert_eq!(c.classes.len(), 25);
    // 1892 from the guide and the curios its list lacks.
    assert_eq!(c.items.len(), 1892 + 68);
    assert_eq!(c.passives.len(), 183 + 494);
    assert_eq!(c.elixirs.len(), 38);
    assert!(c.spells.len() > 800 && c.parts.len() > 150 && c.materials.len() > 300);
    assert!(c.affixes.len() > 80 && c.gems.len() > 60 && c.enchants.len() > 150);
}
#[test]
fn item_stats_become_bonuses() {
    let c = Catalog::get();
    let i = c.item("jewelry:unique_crit_ring").expect("ring");
    assert!(i.slots.contains(&"ring".to_string()));
    let crown = c.items.iter().find(|i| i.name == "Shiny Crown").unwrap();
    assert!(crown.stats.contains(&Bonus::new("Spell power", Op::Base, 0.05)));
}
#[test]
fn slot_names_are_the_ones_the_pack_uses() {
    let c = Catalog::get();
    assert_eq!(c.default_slots["ring"], 2);
    assert!(!c.default_slots.contains_key("curio"));
    // Rings, sheaths and talismans moved to other slots in this pack.
    for i in &c.items {
        for s in &i.slots {
            assert!(!["rings", "sheath", "waist", "talisman"].contains(&s.as_str()), "{} {s}", i.name);
        }
    }
}
#[test]
fn every_wearable_of_the_artifacts_mod_can_be_picked() {
    let c = Catalog::get();
    let worn: Vec<_> = c.items.iter().filter(|i| i.id.starts_with("artifacts:")).collect();
    assert_eq!(worn.len(), 41);
    for i in worn {
        assert!(i.slots.len() == 1 && i.category == "Curio", "{}", i.id);
        assert!(!i.text.is_empty() && !i.sources.is_empty(), "{}", i.id);
        assert!(c.icon(i.icon.expect("an icon")).is_some_and(|s| s.starts_with("iVBOR")), "{}", i.id);
    }
    for (id, slot) in [("crystal_heart", "belt"), ("feral_claws", "hands"), ("bunny_hoppers", "feet"), ("cowboy_hat", "head"), ("cross_necklace", "necklace")] {
        assert_eq!(c.item(&format!("artifacts:{id}")).unwrap().slots, [slot]);
    }
}
#[test]
fn items_the_player_cannot_get_are_not_offered() {
    let c = Catalog::get();
    for id in ["aces_spell_utils:example_curio", "somakespells:starless_grimoire_spell_book", "kubejs:bloodlust", "spell_engine:spell_book", "tide:fish_finder"] {
        assert!(c.item(id).is_none(), "{id}");
    }
}
#[test]
fn an_item_fits_in_every_slot_the_pack_allows() {
    let c = Catalog::get();
    let slots = |id: &str| c.item(id).unwrap().slots.clone();
    assert_eq!(slots("traveloptics:lightning_echo"), ["necklace", "charm"]);
    assert_eq!(slots("minecraft:elytra"), ["back"]);
    let gauntlet = c.item("roacw:elemental_gauntlet").unwrap();
    assert_eq!((gauntlet.category.as_str(), gauntlet.damage), ("Curio", None));
    assert_eq!(gauntlet.slots, ["hands"]);
}
#[test]
fn no_item_is_listed_twice() {
    let c = Catalog::get();
    let ids: std::collections::BTreeSet<_> = c.items.iter().map(|i| &i.id).collect();
    assert_eq!(ids.len(), c.items.len());
}
#[test]
fn slots_nothing_fits_in_are_left_out() {
    let c = Catalog::get();
    for s in c.default_slots.keys() {
        assert!(c.items.iter().any(|i| i.slots.contains(s)), "{s}");
    }
}
#[test]
fn a_new_build_has_the_default_slots_and_nothing_else() {
    let b = Build::new();
    let c = Catalog::get();
    assert_eq!(b.curios.len(), c.default_slots.values().sum::<u32>() as usize);
    assert_eq!(b.armor.len(), 4);
    assert!(b.classes.is_empty());
    assert!(!b.exploits);
}
#[test]
fn a_build_survives_being_saved_and_loaded() {
    let mut b = Build::new();
    b.name = "Test".into();
    b.weapon.item = "minecraft:diamond_sword".into();
    b.classes.push(ClassPick { id: "kensei".into(), ..Default::default() });
    let text = serde_json::to_string(&b).unwrap();
    assert_eq!(serde_json::from_str::<Build>(&text).unwrap(), b);
}
#[test]
fn missing_fields_in_a_saved_build_get_defaults() {
    let b: Build = serde_json::from_str(r#"{"name":"Old"}"#).unwrap();
    assert_eq!((b.name.as_str(), b.armor.len()), ("Old", 4));
}
#[test]
fn every_class_build_can_be_a_starting_point() {
    let c = Catalog::get();
    for class in &c.classes {
        let b = c.starter(&class.id).unwrap_or_else(|| panic!("{}", class.id));
        assert_eq!(b.classes[0].id, class.id);
        assert!(!b.classes[0].skills.is_empty(), "{}", class.id);
        assert!(b.armor.iter().any(|g| !g.item.is_empty()), "{}", class.id);
        assert!(b.curios.iter().any(|g| !g.gear.item.is_empty()), "{}", class.id);
        assert!(b.weapon.parts.is_some() || !b.weapon.item.is_empty(), "{}", class.id);
    }
}
#[test]
fn a_starter_puts_more_items_than_slots_in_extra_slots() {
    let b = Catalog::get().starter("kensei").unwrap();
    let hands = b.curios.iter().filter(|c| c.slot == "hands" && !c.gear.item.is_empty()).count();
    assert_eq!(hands, 2);
}
#[test]
fn the_class_weapon_is_built_from_parts_that_fit() {
    let c = Catalog::get();
    let w = c.class_weapon("kensei").unwrap();
    assert!(w.all().iter().any(|p| p.id == "blade_katana"));
    assert!(w.all().iter().any(|p| p.id == "guard_normal"));
    fn check(c: &Catalog, p: &Part) {
        let m = &c.parts[&p.id];
        for (k, child) in &p.slots {
            let s = m.slots.iter().find(|s| &s.key == k).expect("slot exists");
            assert!(s.fits.contains(&child.id));
            check(c, child);
        }
    }
    check(c, &w);
}
#[test]
fn affixes_switched_off_by_the_pack_are_not_offered() {
    for id in ["apotheosis:armor/attribute/blessed", "irons_spellbooks:armor/attribute/spell_power", "apotheosis:sword/attribute/intricate"] {
        assert!(Catalog::get().affixes.iter().all(|a| a.id != id), "{id}");
    }
}
#[test]
fn the_workshop_offers_every_kind_of_modular_weapon_once() {
    let c = Catalog::get();
    let all = c.weapons();
    let names: Vec<&str> = all.iter().map(|w| w.name.as_str()).collect();
    for n in ["Sword", "Longsword", "Katana", "Cleaver", "Glaive", "Halberd", "Hammer", "Mace", "Hookshot", "Claws", "Long Bow", "Repeater Crossbow", "Six Shooter", "Flintlock", "Shotgun", "Shuriken"] {
        assert_eq!(names.iter().filter(|x| **x == n).count(), 1, "{n}");
    }
    assert!(all.len() > 50 && names.iter().all(|n| !n.contains("Blade)") && !n.ends_with(" Head") && !n.ends_with(" body")), "{names:?}");
    for class in &c.classes {
        assert!(all.iter().any(|w| w.classes.contains(&class.name)), "{}", class.name);
    }
    for w in &all {
        assert!(!w.group.is_empty() && w.id.starts_with("modular:"));
        let mut b = Build::new();
        b.weapon.parts = Some(w.part.clone());
        let r = superior_builds::builder::dps::report(c, &b);
        assert!(r.dps > 1.0, "{} does {}", w.name, r.dps);
    }
    let hands = |n: &str| all.iter().find(|w| w.name == n).unwrap().hands;
    assert_eq!((hands("Katana"), hands("Dagger"), hands("Flintlock"), hands("Long Bow")), (2, 1, 1, 2));
}
#[test]
fn a_whole_weapon_can_be_made_of_one_material() {
    let c = Catalog::get();
    let bow = c.weapons().into_iter().find(|w| w.name == "Long Bow").unwrap().part;
    let gold = c.with_material(&bow, "gold");
    let of = |p: &Part, id: &str| p.all().iter().find(|p| p.id.starts_with(id)).unwrap().material.clone();
    assert_eq!(of(&gold, "bow_arms"), "gold");
    // A string cannot be gold, so it stays as it was.
    assert_eq!(of(&gold, "bow_string"), if c.fits("bow_string_normal", c.material("gold").unwrap()) { "gold".into() } else { of(&bow, "bow_string") });
}

#[test]
fn small_nodes_show_names_instead_of_markup() {
    let c = Catalog::get();
    assert!(c.small.iter().all(|n| !n.name.contains('{')), "{:?}", c.small.iter().find(|n| n.name.contains('{')).map(|n| &n.name));
    // Saved builds keep the node by its id, so the id must not change.
    let orb = c.small.iter().find(|n| n.name.starts_with("+3% chance for an extra Orb")).expect("an Orb node");
    assert!(orb.id.contains("orb"), "{}", orb.id);
}
#[test]
fn every_weapon_with_damage_has_an_attack_speed() {
    let missing: Vec<&str> = Catalog::get().items.iter().filter(|i| i.category == "Weapon" && i.damage.is_some() && i.speed.is_none()).map(|i| i.id.as_str()).collect();
    assert!(missing.is_empty(), "they would count as fast as bare hands: {missing:?}");
}
#[test]
fn weapons_have_the_damage_and_speed_of_the_pack() {
    for (id, damage, speed) in [
        ("simplyswords:hearthflame", 14.0, 0.8),
        ("simplyswords:enigma", 13.0, 0.8),
        ("simplyswords:emberlash", 6.0, 2.5),
        ("simplyswords:slumbering_lichblade", 13.0, 0.9),
        ("simplyswords:the_devourer", 12.0, 1.2),
        ("alexscaves:sharpened_candy_cane", 4.0, 8.0),
        ("twilightforest:gold_minotaur_axe", 7.0, 1.2),
        ("twilightforest:diamond_minotaur_axe", 10.0, 1.0),
        ("companions:crystallized_blood_sword", 8.0, 1.6),
        ("enigmaticlegacy:ender_slayer", 8.0, 1.4),
        ("prefab:item_swift_blade_osmium", 5.5, 4.5),
        ("simplyswords:runic_warglaive", 9.0, 1.8),
        ("simplyswords:watching_warglaive", 9.0, 1.8),
        ("simplyswords:magiscythe", 10.0, 1.6),
        ("simplyswords:magispear", 10.0, 1.5),
        ("simplyswords:watcher_claymore", 12.0, 1.2),
    ] {
        let i = Catalog::get().item(id).unwrap();
        assert_eq!((i.damage, i.speed), (Some(damage), Some(speed)), "{id}");
    }
}
/// The values of one label in a list such as `r1: Uses 2; Range 5` by rank.
fn by_rank(list: &[String], label: &str) -> Vec<(u8, String)> {
    let lines = list.iter().flat_map(|l| l.split("; r").enumerate().map(|(n, x)| if n == 0 { x.to_string() } else { format!("r{x}") }));
    lines
        .filter_map(|l| {
            let (rank, text) = l.strip_prefix('r')?.split_once(": ")?;
            let value = text.split("; ").find_map(|p| p.strip_prefix(label)?.strip_prefix(' '))?.to_string();
            Some((rank.parse().ok()?, value))
        })
        .collect()
}
fn ranks_of(class: &str, skill: &str, option: &str) -> Vec<String> {
    let s = Catalog::get().class(class).unwrap().skills.iter().find(|s| s.name == skill).unwrap();
    if option.is_empty() {
        return s.ranks.clone();
    }
    s.choices.iter().filter_map(|c| c.strip_prefix(&format!("{option}: "))).filter(|c| c.starts_with('r')).map(str::to_string).collect()
}
#[test]
fn spell_levels_follow_the_rank_of_the_skill() {
    for (class, skill, option, label) in [
        ("kensei", "Basilisk", "", "Splitting Shuriken level"),
        ("kensei", "Typhon", "", "Dragon Glide: Level"),
        ("mercenary", "Artillery Strike", "Holy", "Rain of Holy Arrows"),
        ("stormborn", "Vortex", "Frost", "Frostwave Spell level"),
        ("stormborn", "Maelstrom", "Lightning", "Chain Lightning: Spell level"),
        ("stormborn", "Stormlance", "", "Shockwave Spell level"),
        ("stormborn", "Stormlance", "Lightning", "Chain Lightning Spell level"),
        ("stormborn", "Tempest", "Frost", "Ice Pillar Spell level"),
        ("stormborn", "Galeforce", "", "Almighty Push Spell level"),
        ("stormborn", "Cyclone", "Lightning", "Shockwave Spell level"),
        ("stormborn", "Stormlord", "", "Storm Charge: Lightning Despair Spell level"),
        ("berserker", "Nidhogg", "Surtr", "Solar Storm level"),
        ("bloodripper", "Rage", "", "Blood Slash level"),
        ("reaper", "Dead Man's Dance", "", "Flaming Strike level"),
        ("trickster", "Crystalline Illusion", "", "Magic Missile: Level"),
        ("trickster", "Illusionist", "", "Magic Missile level"),
        ("warmonger", "Rolling Thunder", "", "Lightning Chain Grapple level"),
    ] {
        let got: Vec<String> = by_rank(&ranks_of(class, skill, option), label).into_iter().map(|(r, v)| format!("{r}:{v}")).collect();
        assert_eq!(got, ["1:1", "2:2", "3:3", "4:4", "5:5"], "{class} {skill}: {label}");
    }
}
#[test]
fn no_spell_level_is_one_rank_behind() {
    let c = Catalog::get();
    for class in &c.classes {
        for s in &class.skills {
            let lists = s.choices.iter().filter_map(|c| c.split_once(": r")).map(|(_, l)| vec![format!("r{l}")]).chain([s.ranks.clone()]);
            for list in lists {
                for part in list.iter().flat_map(|l| l.split("; ")).filter_map(|p| p.rsplit_once(' ')).map(|(l, _)| l.split_once(": ").filter(|(r, _)| r.starts_with('r') && r.len() == 2).map_or(l, |x| x.1)) {
                    let at = |rank: u8| by_rank(&list, part).into_iter().find(|(r, _)| *r == rank).map(|x| x.1);
                    assert!(!(at(2).as_deref() == Some("1") && at(3).as_deref() == Some("2")), "{} {}: {part}", class.id, s.name);
                }
            }
        }
    }
}
#[test]
fn levels_that_do_not_go_from_one_to_five() {
    let values = |class, skill, label| by_rank(&ranks_of(class, skill, ""), label).into_iter().map(|x| x.1).collect::<Vec<_>>();
    assert_eq!(values("disciple", "Combustion", "Sunbeam level"), ["2", "4", "6", "8", "10"]);
    assert_eq!(values("warmonger", "Storm Vault", "Wind Jump level"), ["1", "2", "3"], "the pack stops at 3");
    assert_eq!(values("monk", "Ascendance", "Wind Jump level"), ["I", "II", "III"], "the spell has 3 levels");
    assert_eq!(values("nomad", "Mining Fever", "Fever: Maximum"), ["25", "50", "75", "100", "125"]);
}
#[test]
fn rank_lists_start_at_rank_1() {
    for (class, skill, option, label, first) in [
        ("kensei", "Basilisk", "", "Charge chance", "20%"),
        ("stormborn", "Vortex", "Lightning", "Static Shock Duration", "3s"),
        ("stormborn", "Stormlance", "Frost", "Frozen Duration", "3s"),
        ("stormborn", "Stormlance", "Lightning", "Shocked Duration", "3s"),
        ("nomad", "Mining Fever", "", "Fever: Maximum", "25"),
        ("nomad", "Mining Fever", "", "Fever: Final bonus at", "25"),
        ("nomad", "Sisyphean Thrall", "", "Charges", "1"),
        ("disciple", "Flaming Crown", "", "Fire Orbiter: Maximum active", "1"),
        ("soulbinder", "Of One Flesh, Begat Many", "", "Minions: Count", "2"),
        ("pirate", "Fortune and Folly", "", "Lootr chests: Luck per reroll", "+0"),
        ("pirate", "Fortune and Folly", "", "Lootr chests: Rerolls", "1"),
        ("reaper", "Ashen Decoy", "", "Decoy: Scorch power", "100%"),
        ("runeweaver", "Residual Magic", "", "Runes: Maximum", "1"),
        ("runeweaver", "Living Scripture", "", "Tomes: Maximum active", "1"),
        ("trickster", "Dancing Daggers", "", "Additional projectiles", "2"),
        ("shinobi", "Seeking Steel", "", "Ricochet: Maximum count", "1"),
        ("shinobi", "Spiritbound Leap", "", "Forward launch speed", "1.2 blocks/tick"),
        ("shinobi", "Spiritbound Leap", "", "Upward launch speed", "0.55 blocks/tick"),
    ] {
        assert_eq!(by_rank(&ranks_of(class, skill, option), label).first(), Some(&(1, first.to_string())), "{class} {skill}: {label}");
    }
    let tempest = by_rank(&ranks_of("stormborn", "Tempest", "Frost"), "Chilled Duration");
    assert_eq!(tempest.first(), Some(&(2, "6s".to_string())), "this effect starts at rank 2");
}
#[test]
fn every_strength_belongs_to_a_skill_or_a_technique() {
    let c = Catalog::get();
    for (key, all) in &c.strengths {
        let (owner, name) = key.split_once('/').unwrap();
        let skill = c.class(owner).and_then(|k| k.skills.iter().find(|s| s.name == name));
        assert!(skill.is_some() || c.techniques.get(owner).is_some_and(|t| t.iter().any(|t| t.name == name)), "{key}");
        for s in all {
            assert!(s.on == "always" || tries(&s.on).is_some(), "{key}: {}", s.on);
            assert!(s.on != "use" || (1..=5).all(|r| s.every.at(r) > 0.0), "{key}: used without a pause");
            assert!((1..=5).all(|r| (0.0..=1.0).contains(&s.chance.at(r))), "{key}");
            assert!((2..=5).all(|r| s.worth(r) >= s.worth(r - 1)), "{key} gets worse with rank");
            assert!(s.pick.is_empty() || skill.unwrap().options().iter().any(|(_, names)| names.contains(&s.pick)), "{key}: {}", s.pick);
        }
    }
}

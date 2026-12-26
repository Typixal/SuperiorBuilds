use superior_builds::builder::{analysis::analyse, catalog::Catalog, code::*, dps::report, export::*, model::*};

fn c() -> &'static Catalog {
    Catalog::get()
}
fn text(b: &Build) -> Vec<String> {
    let r = report(c(), b);
    let a = analyse(c(), b, &r);
    discord(c(), b, &r, &a)
}

#[test]
fn every_class_build_survives_export_and_import() {
    for k in &c().classes {
        let b = c().starter(&k.id).unwrap();
        let back = decode(c(), &encode(&b)).unwrap();
        assert!(back.skipped.is_empty(), "{} {:?}", k.id, back.skipped);
        assert_eq!(back.build, b, "{}", k.id);
    }
}
#[test]
fn a_full_custom_build_survives_too() {
    let mut b = c().starter("berserker").unwrap();
    b.name = "Tëst ✨".into();
    b.notes = "Line one\nline two".into();
    b.weapon.affixes.push(Upgrade { id: c().affixes[3].id.clone(), rarity: "ancient".into() });
    b.weapon.enchants.push(Enchant { id: "minecraft:sharpness".into(), level: 9 });
    b.offhand = b.weapon.clone();
    b.classes[0].picks.insert("Jörmungandr|Týr".into());
    b.small.insert(c().small[4].id.clone(), 7);
    b.extra.push(Bonus::new("Spell power", Op::Total, -0.25));
    b.switches.insert("Target has Bleeding".into());
    b.stacks.insert("Bloodlust".into(), 80.0);
    b.target = Target { name: "Mine".into(), health: 512.5, armor: 7.5, count: 3 };
    b.roll = Roll::High;
    b.exploits = true;
    b.spells[0].hits = 2.5;
    assert_eq!(decode(c(), &encode(&b)).unwrap().build, b);
}
#[test]
fn a_code_is_found_inside_a_whole_message() {
    let b = c().starter("kensei").unwrap();
    let message = text(&b).join("\n");
    assert_eq!(decode(c(), &message).unwrap().build, b);
}
#[test]
fn damaged_and_foreign_codes_are_refused_with_a_reason() {
    let code = encode(&c().starter("kensei").unwrap());
    let mut cut = code.clone();
    cut.truncate(code.len() - 7);
    let mut swapped: Vec<char> = code.chars().collect();
    swapped[20] = if swapped[20] == 'A' { 'B' } else { 'A' };
    for bad in [cut, swapped.into_iter().collect(), "SB1-".into(), "SB1-!!!!".into()] {
        assert!(decode(c(), &bad).unwrap_err().contains("damaged"), "{bad}");
    }
    assert!(decode(c(), "hello").unwrap_err().contains("No build code"));
    assert!(decode(c(), &code.replacen("SB1-", "SB7-", 1)).unwrap_err().contains("newer version"));
}
#[test]
fn unknown_items_are_skipped_and_counted() {
    let mut b = c().starter("kensei").unwrap();
    b.armor[0].item = "future:helmet".into();
    let back = decode(c(), &encode(&b)).unwrap();
    assert!(back.build.armor[0].item.is_empty());
    assert_eq!(back.skipped.len(), 1);
    assert!(back.skipped[0].contains("Helmet"));
}
#[test]
fn no_two_ids_share_a_hash() {
    assert_eq!(collisions(c()), Vec::<String>::new());
}
#[test]
fn every_message_part_fits_in_discord() {
    for k in &c().classes {
        let mut b = c().starter(&k.id).unwrap();
        for g in b.armor.iter_mut() {
            g.affixes = c().affixes[..6].iter().map(|a| Upgrade { id: a.id.clone(), rarity: "mythic".into() }).collect();
        }
        b.notes = "word ".repeat(900);
        let parts = text(&b);
        for p in &parts {
            assert!(p.chars().count() <= 2000, "{} {}", k.id, p.chars().count());
            assert_eq!(p.matches("```").count() % 2, 0);
        }
        assert_eq!(parts.iter().filter(|p| p.contains("SB1-")).count(), 1);
    }
}
#[test]
fn the_message_shows_the_important_things() {
    let b = c().starter("kensei").unwrap();
    let all = text(&b).join("\n");
    for s in ["Venom crit duelist", "DPS", "Kensei", "Viper", "Katana", "Training dummy", "SB1-"] {
        assert!(all.contains(s), "{s}");
    }
    assert!(!all.contains("Exploits on"));
    let on = Build { exploits: true, ..b };
    assert!(text(&on).join("\n").contains("Exploits on"));
}
#[test]
fn names_cannot_ping_people_or_break_the_layout() {
    let mut b = Build::new();
    b.name = "@everyone **bold** `x` ||y|| <@123> [a](http://b)".into();
    let t = text(&b).remove(0);
    let title = t.lines().next().unwrap();
    assert!(!title.contains("@everyone") && !title.contains("<@123>"), "{title}");
    assert!(title.contains("\\*\\*bold\\*\\*") && title.contains("\\`x\\`"), "{title}");
}

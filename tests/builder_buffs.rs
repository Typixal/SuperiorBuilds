//! Timed buffs, marks on the target and echoes, averaged over a fight.
use superior_builds::builder::{buffs::*, catalog::Catalog, dps::*, model::*};

fn c() -> &'static Catalog {
    Catalog::get()
}
fn near(a: f64, b: f64, off: f64) {
    assert!((a - b).abs() <= off, "{a} is not {b}");
}
fn with(weapon: &str, class: &str, skills: &[&str]) -> Build {
    let mut b = Build::new();
    b.weapon.parts = c().class_weapon(weapon);
    let skills = skills.iter().map(|s| (s.to_string(), 5)).collect();
    b.classes.push(ClassPick { id: class.into(), skills, ..Default::default() });
    b
}
fn stack(r: &Report, name: &str) -> f64 {
    r.stacks.iter().find(|s| s.name == name).unwrap_or_else(|| panic!("{name} in {:?}", r.stacks)).value
}
fn grant(chance: f64, rate: f64, seconds: f64, cooldown: f64) -> Grant {
    Grant { chance, rate, seconds, cooldown, stacks: 1.0, max: 1.0, mode: Mode::Stack }
}

#[test]
fn a_buff_that_every_hit_renews_is_always_up() {
    near(grant(1.0, 2.0, 5.0, 0.0).average(), 1.0, 0.02);
}
#[test]
fn a_buff_with_a_chance_is_up_part_of_the_time() {
    // Two hits a second at 10% and five seconds: one try in e fails to keep it going.
    near(grant(0.1, 2.0, 5.0, 0.0).average(), 1.0 - (-1.0f64).exp(), 0.02);
    assert_eq!(grant(0.1, 0.0, 5.0, 0.0).average(), 0.0);
    assert_eq!(grant(0.0, 9.0, 5.0, 0.0).average(), 0.0);
}
#[test]
fn a_buff_used_by_hand_is_up_for_its_time_out_of_its_cooldown() {
    near(grant(1.0, 1e9, 10.0, 40.0).average(), 0.25, 1e-6);
    near(grant(1.0, 1e9, 60.0, 40.0).average(), 1.0, 1e-6);
}
#[test]
fn stacks_build_up_and_stop_at_the_highest_number() {
    let g = Grant { max: 5.0, ..grant(1.0, 10.0, 5.0, 0.0) };
    near(g.average(), 5.0, 0.05);
    // Without a limit a minute of fighting is not enough to build up more than its hits.
    let g = Grant { max: 256.0, ..grant(1.0, 2.0, 5.0, 0.0) };
    near(g.average(), 60.0, 1.0);
}
#[test]
fn stacks_that_run_out_one_by_one_and_times_that_add_up() {
    let own = Grant { max: 100.0, mode: Mode::Own, ..grant(0.5, 2.0, 6.0, 0.0) };
    near(own.average(), 6.0, 0.1);
    let time = Grant { mode: Mode::Time, ..grant(0.5, 1.0, 1.0, 0.0) };
    near(time.average(), 0.5, 1e-6);
    let level = Grant { stacks: 3.0, max: 3.0, mode: Mode::Level, ..grant(1.0, 1e9, 10.0, 20.0) };
    near(level.average(), 1.5, 1e-6);
}

#[test]
fn every_effect_with_a_number_is_known_to_the_calculation() {
    for (id, e) in &c().buffs {
        assert!(!e.name.is_empty(), "{id}");
        let counts = !e.stats.is_empty() || e.taken + e.dot + e.burn + e.burst > 0.0 || !e.cast.is_empty();
        assert!(counts, "{id} does nothing");
        assert!(e.cast.is_empty() || c().spell(&e.cast).is_some(), "{id}: {}", e.cast);
    }
}
#[test]
fn a_buff_from_critical_hits_raises_attack_speed_on_average() {
    let mut b = with("bloodripper", "bloodripper", &["Blood Fever"]);
    b.extra.push(Bonus::new("Critical chance", Op::Add, 1.0));
    let r = report(c(), &b);
    let haste = stack(&r, "Average Lesser Haste");
    assert!(haste > 1.0 && haste <= 6.0, "{haste}");
    let mut none = b.clone();
    none.stacks.insert("Average Lesser Haste".into(), 0.0);
    let without = report(c(), &none);
    assert!(r.weapon.rate > without.weapon.rate);
    assert!(quick(c(), &b) > quick(c(), &none));
    near(quick(c(), &b), r.dps, 1e-6);
}
#[test]
fn an_average_can_be_replaced_and_says_what_it_was() {
    let mut b = with("bloodripper", "bloodripper", &["Blood Fever"]);
    b.stacks.insert("Average Lesser Haste".into(), 6.0);
    let r = report(c(), &b);
    let s = r.stacks.iter().find(|s| s.name == "Average Lesser Haste").unwrap();
    assert_eq!(s.value, 6.0);
    assert!(s.average.unwrap() < 6.0);
    assert_eq!(s.kind, "average");
}
#[test]
fn bleeding_deals_damage_of_its_own_and_opens_other_skills() {
    let alone = report(c(), &with("vampire", "vampire", &["Scarlet Shadow"]));
    assert_eq!(stack(&alone, "Average Lesser Haste"), 0.0);
    let r = report(c(), &with("vampire", "vampire", &["Scarlet Shadow", "Hemorrhage"]));
    let bleeding = stack(&r, "Average Bleeding");
    assert!(bleeding > 0.3 && bleeding <= 1.0, "{bleeding}");
    let part = r.parts.iter().find(|p| p.name.starts_with("Bleeding")).expect("bleeding deals damage");
    near(part.dps, bleeding * 0.5, 0.01);
    assert!(stack(&r, "Average Lesser Haste") > 0.0);
    // Switching the condition on counts it as always true.
    let mut on = with("vampire", "vampire", &["Scarlet Shadow"]);
    on.switches.insert("Target has Bleeding".into());
    assert!(stack(&report(c(), &on), "Average Lesser Haste") >= stack(&r, "Average Lesser Haste"));
}
#[test]
fn kills_count_only_when_the_player_says_how_many() {
    let mut b = with("disciple", "disciple", &["Avatar Of Cinders"]);
    b.classes[0].picks.insert("Avatar Of Cinders|Cinder Affinity".into());
    let r = report(c(), &b);
    let s = r.stacks.iter().find(|s| s.name == "Kills per minute").expect("asks for kills");
    assert_eq!((s.value, s.kind.as_str()), (0.0, "rate"));
    b.stacks.insert("Kills per minute".into(), 20.0);
    b.switches.insert("During Avatar of Cinders".into());
    assert!(stack(&report(c(), &b), "Average Fire Affinity") > 1.0);
}
#[test]
fn an_echo_repeats_part_of_the_spells() {
    let mut b = with("monk", "monk", &["Awakening"]);
    b.weapon = Default::default();
    let id = &c().spells.iter().find(|s| s.name == "Fireball" && s.formula.is_some()).unwrap().id;
    b.spells = vec![SpellPick { id: id.clone(), level: 1, hits: 1.0 }];
    let r = report(c(), &b);
    let spell = r.spells[0].dps;
    assert!(spell > 0.0, "{:?} {:?}", r.spells, r.weapon);
    let echo: f64 = r.parts.iter().filter(|p| p.name.starts_with("Echo")).map(|p| p.dps).sum();
    // Two perks, each repeating half of the casts.
    near(echo / spell, 1.0, 0.05);
}
#[test]
fn skills_that_only_help_in_other_ways_are_not_called_missing() {
    let r = report(c(), &with("vampire", "vampire", &["Christened In Blood"]));
    assert!(r.uncounted.iter().all(|u| !u.contains("Christened")), "{:?}", r.uncounted);
}
#[test]
fn a_primed_hit_counts_once_for_every_use() {
    let mut b = with("disciple", "disciple", &["Unholy Oath"]);
    let r = report(c(), &b);
    assert_eq!(r.parts.len(), 1);
    assert_eq!(stack(&r, "Unholy Oath: uses per minute"), 0.0);
    b.stacks.insert("Unholy Oath: uses per minute".into(), 6.0);
    let r = report(c(), &b);
    let p = r.parts.iter().find(|p| p.name.contains("Unholy Oath")).expect("Raise Hell counts");
    assert!(p.detail.contains("6 times per minute"), "{}", p.detail);
}
#[test]
fn a_skill_set_off_by_one_spell_needs_that_spell() {
    // Rite Of Cinders casts Sunbeam every 30 seconds, and Infernal Rite follows Sunbeam hits only.
    let mut b = with("disciple", "disciple", &["Rite Of Cinders"]);
    b.switches.insert("During Avatar of Cinders".into());
    b.classes[0].picks.insert("Rite Of Cinders|Infernal Rite".into());
    let r = report(c(), &b);
    let p = r.parts.iter().find(|p| p.name.starts_with("Raise Hell")).expect("follows its Sunbeam");
    assert!(p.detail.contains(" 1.9 times per minute"), "{}", p.detail);
}
#[test]
fn being_hit_counts_only_when_the_player_says_how_often() {
    let mut b = with("battlemage", "battlemage", &["Jupiter's Gift"]);
    let has = |b: &Build| report(c(), b).parts.iter().any(|p| p.name.contains("Jupiter's Gift"));
    assert!(!has(&b));
    b.stacks.insert("Enemy hits per minute".into(), 30.0);
    assert!(has(&b));
}
#[test]
fn skills_read_by_hand_count_or_say_that_they_add_no_damage() {
    let r = report(c(), &with("vampire", "vampire", &["Dark Flight"]));
    assert!(r.no_damage.contains(&"Dark Flight".to_string()));
    assert!(r.uncounted.iter().all(|u| !u.contains("Dark Flight")));
    // The affinity follows the school of the first spell.
    let mut b = with("battlemage", "battlemage", &["Covenant of Power"]);
    let ice = c().spells.iter().find(|s| s.school.eq_ignore_ascii_case("ice") && s.formula.is_some()).unwrap();
    b.spells = vec![SpellPick { id: ice.id.clone(), level: 1, hits: 1.0 }];
    let r = report(c(), &b);
    assert_eq!(stack(&r, "Average Ice Affinity"), 5.0);
    let crits = |s: &[&str]| report(c(), &with("kensei", "kensei", s)).parts.iter().any(|p| p.name.starts_with("Venom"));
    assert!(crits(&["Viper"]));
}
#[test]
fn most_skills_are_understood() {
    let skills: Vec<_> = c().classes.iter().flat_map(|c| &c.skills).collect();
    let read = skills.iter().filter(|s| !s.effects.is_empty() || s.harmless).count();
    assert!(read >= 315, "{read} of {}", skills.len());
}
#[test]
fn every_number_fits_in_a_share_code() {
    for k in &c().classes {
        let names: Vec<&str> = k.skills.iter().map(|s| s.name.as_str()).collect();
        for s in report(c(), &with(&k.id, &k.id, &names)).stacks {
            assert!(s.name.len() <= 60, "{}", s.name);
        }
    }
}

//! The text of the class skills.
use serde_json::Value;

/// Every skill, with its class.
fn skills() -> Vec<(String, Value)> {
    let all: Vec<Value> = serde_json::from_str(include_str!("../content/data/codex_classes.json")).unwrap();
    all.iter().flat_map(|c| c["skills"].as_array().unwrap().iter().map(|s| (c["name"].as_str().unwrap().to_string(), s.clone())).collect::<Vec<_>>()).collect()
}
/// The text of a part of a skill: its lines, or its perks with their names.
fn text(skill: &Value, part: &str) -> String {
    let line = |l: &Value| l.as_str().map_or_else(|| format!("{}: {}", l["name"].as_str().unwrap(), l["text"].as_str().unwrap()), str::to_string);
    skill[part].as_array().unwrap().iter().map(line).collect::<Vec<_>>().join("\n")
}

#[test]
fn every_skill_has_its_text() {
    let all = skills();
    assert_eq!(all.len(), 349);
    // Two skills have all of their text in the ranks and perks.
    assert!(all.iter().all(|(_, s)| s["name"].is_string() && s["type"].is_string() && ["description", "ranks", "perks"].iter().any(|part| !text(s, part).is_empty())));
    let (class, warpath) = all.iter().find(|(_, s)| s["name"] == "Warpath").unwrap();
    assert_eq!(class, "Battlemage");
    assert!(text(warpath, "description").contains("2% chance to consume no Mana"));
    assert!(text(warpath, "ranks").contains("r5: Free cast chance 10%"));
    assert!(text(warpath, "perks").contains("Arcane Rebate"));
}
#[test]
fn skills_carry_the_2_0_4_text() {
    let all = skills();
    for (skill, part, wanted) in [
        ("Arcane Might", "description", "▸ Cooldown: 1s"),
        ("Battlefever", "description", "up to 2 stacks"),
        ("Battlefever", "ranks", "Max stacks 10"),
        ("Carnage", "description", "▸ Cooldown: 1s"),
        ("Concentrated Sorcery", "description", "▸ Cooldown: 1s"),
        ("Elemental Adaptation", "description", "▸ Cooldown: 1s"),
        ("Prismatic Fracture", "description", "▸ Cooldown: 1s"),
        ("Spellbound Chains", "description", "▸ Cooldown: 1s"),
        ("Living Scripture", "perks", "a spell they trigger. ▸ Cooldown: 1s"),
        ("Overlord", "perks", "Mutilate for 10s. ▸ Cooldown: 1s"),
        ("Black Death", "description", "the selected Cask has a 10% chance"),
        ("I Bid Thee Kneel", "description", "▸ Cooldown: 30s"),
        ("I Bid Thee Kneel", "ranks", "Cooldown 27.5s"),
        ("Miasma", "description", "form a Gang of Summoned Pets"),
        ("Miasma", "ranks", "Max Rat followers 10"),
        ("Pestilence", "description", "The Rat Leader cannot gain Speed."),
        ("Sailor Songs and Sea Shanties", "description", "Lesser Resistance I for 2s"),
        ("Verminlord", "description", "gain a Rat as a Summoned Pet"),
    ] {
        let v = text(&all.iter().find(|(_, s)| s["name"] == skill).unwrap().1, part);
        assert!(v.contains(wanted), "{skill}: {v}");
    }
}
#[test]
fn skills_removed_in_2_0_4_are_gone() {
    let all = serde_json::to_string(&skills()).unwrap();
    for gone in ["Timber and Tide", "Boarding Party"] {
        assert!(!all.contains(gone), "{gone}");
    }
}

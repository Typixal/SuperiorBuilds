use superior_builds::data::*;

const CODEX: &str = include_str!("../content/data/codex_classes.json");

fn col(t: &Table, name: &str) -> usize {
    t.columns
        .iter()
        .position(|c| c == name)
        .unwrap_or_else(|| panic!("no column {name}"))
}
fn row<'a>(t: &'a Table, column: &str, value: &str) -> &'a Vec<String> {
    let c = col(t, column);
    t.rows
        .iter()
        .find(|r| r[c] == value)
        .unwrap_or_else(|| panic!("no row {value}"))
}

#[test]
fn every_codex_skill_becomes_a_row() {
    let t = skills(CODEX).unwrap();
    assert_eq!(t.rows.len(), 349);
    assert!(t.rows.iter().all(|r| r.len() == t.columns.len()));
    let r = row(&t, "Skill", "Warpath");
    assert_eq!(r[col(&t, "Class")], "Battlemage");
    assert!(r[col(&t, "Effect")].contains("2% chance to consume no Mana"));
    assert!(r[col(&t, "Ranks")].contains("r5: Free cast chance 10%"));
    assert!(r[col(&t, "Perks")].contains("Arcane Rebate"));
}
#[test]
fn skills_carry_the_2_0_4_text() {
    let t = skills(CODEX).unwrap();
    for (skill, column, text) in [
        ("Arcane Might", "Effect", "▸ Cooldown: 1s"),
        ("Battlefever", "Effect", "up to 2 stacks"),
        ("Battlefever", "Ranks", "Max stacks 10"),
        ("Carnage", "Effect", "▸ Cooldown: 1s"),
        ("Concentrated Sorcery", "Effect", "▸ Cooldown: 1s"),
        ("Elemental Adaptation", "Effect", "▸ Cooldown: 1s"),
        ("Prismatic Fracture", "Effect", "▸ Cooldown: 1s"),
        ("Spellbound Chains", "Effect", "▸ Cooldown: 1s"),
        ("Living Scripture", "Perks", "a spell they trigger. ▸ Cooldown: 1s"),
        ("Overlord", "Perks", "Mutilate for 10s. ▸ Cooldown: 1s"),
        ("Black Death", "Effect", "the selected Cask has a 10% chance"),
        ("I Bid Thee Kneel", "Effect", "▸ Cooldown: 30s"),
        ("I Bid Thee Kneel", "Ranks", "Cooldown 27.5s"),
        ("Miasma", "Effect", "form a Gang of Summoned Pets"),
        ("Miasma", "Ranks", "Max Rat followers 10"),
        ("Pestilence", "Effect", "The Rat Leader cannot gain Speed."),
        ("Sailor Songs and Sea Shanties", "Effect", "Lesser Resistance I for 2s"),
        ("Verminlord", "Effect", "gain a Rat as a Summoned Pet"),
    ] {
        let v = &row(&t, "Skill", skill)[col(&t, column)];
        assert!(v.contains(text), "{skill}: {v}");
    }
}
#[test]
fn skills_removed_in_2_0_4_are_gone() {
    let t = skills(CODEX).unwrap();
    for gone in ["Timber and Tide", "Boarding Party"] {
        assert!(!t.rows.iter().flatten().any(|c| c.contains(gone)), "{gone}");
    }
}
#[test]
fn bad_codex_json_is_an_error() {
    assert!(skills("{").is_err());
}
#[test]
fn passives_split_into_clean_columns() {
    let t = passives(include_str!("../content/data/passives.txt"));
    assert_eq!(t.rows.len(), 151);
    let r = row(&t, "Passive", "Dominion Crown");
    assert_eq!(r[col(&t, "Type")], "Keystone");
    assert_eq!(r[col(&t, "Tree")], "Beastmaster");
    assert!(r[col(&t, "Effect")].starts_with("Control up to 5 Dominated Pets"));
    assert!(t.rows.iter().flatten().all(|c| !c.contains('{')));
}
#[test]
fn passive_copy_count_is_its_own_column() {
    let t = passives("minor | ranger | Edge | 5% more damage x12\n");
    assert_eq!(t.rows[0][col(&t, "Effect")], "5% more damage");
    assert_eq!(t.rows[0][col(&t, "Nodes")], "12");
}
#[test]
fn multipliers_keep_group_kind_and_rule() {
    let t = multipliers(include_str!("../content/data/multipliers.txt"));
    assert_eq!(t.rows.len(), 91);
    let r = row(&t, "Source", "Worldeater");
    assert_eq!(r[col(&t, "Group")], "Class skill");
    assert_eq!(r[col(&t, "Kind")], "More damage");
    assert!(r[col(&t, "Rule")].contains("hammerfall"));
    assert_eq!(
        row(&t, "Source", "Lone Alpha")[col(&t, "Group")],
        "Passive tree"
    );
    assert_eq!(
        row(&t, "Source", "Critical Chains")[col(&t, "Group")],
        "Weapon mastery"
    );
}
#[test]
fn all_twelve_beams_come_from_the_guide() {
    let t = beams(include_str!("../content/pages/max-damage.html"));
    assert_eq!(t.columns, ["Beam", "ID", "Effect on hit"]);
    assert_eq!(t.rows.len(), 12);
    assert_eq!(
        t.rows[0],
        [
            "Lightning",
            "superior_lib:greater_lightning_beam",
            "Static Shock"
        ]
    );
}
#[test]
fn skills_can_be_filtered_and_expanded() {
    let t = skills(CODEX).unwrap();
    assert_eq!(t.name, "Skill");
    assert_eq!(t.filters, ["Class", "Type"]);
    assert_eq!(t.details, ["Ranks", "Perks"]);
}
#[test]
fn table_settings_only_name_real_columns() {
    let all = [
        skills(CODEX).unwrap(),
        passives(include_str!("../content/data/passives.txt")),
        multipliers(include_str!("../content/data/multipliers.txt")),
        beams(include_str!("../content/pages/max-damage.html")),
    ];
    for t in all {
        for c in t.filters.iter().chain(&t.details).chain([&t.name]) {
            assert!(t.columns.contains(c), "{}: {c}", t.id);
        }
    }
}

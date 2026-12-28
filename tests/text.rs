use superior_builds::text::*;

#[test]
fn removes_colour_codes() {
    assert_eq!(clean("§7Restores §bMana§7."), "Restores Mana.");
}
#[test]
fn placeholder_with_label_shows_label() {
    assert_eq!(
        clean("5 {definition:superior_allies:dominate|Dominated Pets} max"),
        "5 Dominated Pets max"
    );
}
#[test]
fn placeholder_without_label_shows_readable_id() {
    assert_eq!(
        clean("{effect:superior_lib:arcane_vulnerability}"),
        "Arcane Vulnerability"
    );
    assert_eq!(clean("{effect:charged}"), "Charged");
}
#[test]
fn unclosed_placeholder_is_kept() {
    assert_eq!(clean("a {broken"), "a {broken");
}
#[test]
fn fold_ignores_case_and_accents() {
    assert_eq!(
        fold("Ragnarök SÉANCE Jörmungandr"),
        "ragnarok seance jormungandr"
    );
    assert_eq!(fold("Enchanter’s"), "enchanter's");
}

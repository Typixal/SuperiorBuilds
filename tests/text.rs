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
fn html_to_text_drops_tags_scripts_and_styles() {
    let h = "<style>p{x}</style><h2>A</h2><p>b <b>c</b></p><script>let z=1<2</script>d";
    assert_eq!(html_to_text(h), "A b c d");
}
#[test]
fn html_to_text_decodes_entities() {
    assert_eq!(
        html_to_text("a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39; &times; &nbsp;f"),
        "a & b <c> \"d\" 'e' × f"
    );
}
#[test]
fn fold_ignores_case_and_accents() {
    assert_eq!(
        fold("Ragnarök SÉANCE Jörmungandr"),
        "ragnarok seance jormungandr"
    );
    assert_eq!(fold("Enchanter’s"), "enchanter's");
}

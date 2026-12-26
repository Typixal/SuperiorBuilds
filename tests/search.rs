use superior_builds::search::*;

fn doc(title: &str, text: &str) -> Doc {
    Doc {
        title: title.into(),
        section: "Test".into(),
        url: "/x".into(),
        find: title.into(),
        text: text.into(),
    }
}
fn titles(h: Vec<Hit>) -> Vec<String> {
    h.into_iter().map(|h| h.title).collect()
}

#[test]
fn every_word_must_match() {
    let i = Index::new(vec![doc("A", "greater beam"), doc("B", "beam only")]);
    assert_eq!(titles(i.search("beam greater", 9)), ["A"]);
}
#[test]
fn words_may_be_split_between_title_and_text() {
    let i = Index::new(vec![doc("Worldeater", "uses aegis")]);
    assert_eq!(titles(i.search("worldeater aegis", 9)), ["Worldeater"]);
}
#[test]
fn title_matches_come_first() {
    let i = Index::new(vec![
        doc("Other", "aegis"),
        doc("Big Aegis", ""),
        doc("Aegis", ""),
    ]);
    assert_eq!(
        titles(i.search("aegis", 9)),
        ["Aegis", "Big Aegis", "Other"]
    );
}
#[test]
fn accents_and_case_do_not_matter() {
    let i = Index::new(vec![doc("Ragnarök", "execute")]);
    assert_eq!(titles(i.search("RAGNAROK", 9)), ["Ragnarök"]);
    assert_eq!(titles(i.search("ragnarök", 9)), ["Ragnarök"]);
}
#[test]
fn blank_or_symbol_query_finds_nothing() {
    let i = Index::new(vec![doc("A", "b % c")]);
    assert!(i.search("", 9).is_empty());
    assert!(i.search("  % & ", 9).is_empty());
}
#[test]
fn snippet_surrounds_the_match() {
    let long = format!("{} Ragnarök needle {}", "é ".repeat(400), "ö ".repeat(400));
    let h = Index::new(vec![doc("A", &long)]).search("needle", 9);
    assert!(h[0].snippet.contains("Ragnarök needle"));
    assert!(h[0].snippet.chars().count() < 220);
}
#[test]
fn limit_is_kept() {
    let i = Index::new((0..50).map(|n| doc(&format!("beam {n}"), "")).collect());
    assert_eq!(i.search("beam", 10).len(), 10);
}

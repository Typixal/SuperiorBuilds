//! Word search over every page section and table row.
use crate::text::fold;
use serde::Serialize;

/// `find` is the text the window should jump to after opening `url`.
#[derive(Debug, Clone, Default)]
pub struct Doc {
    pub title: String,
    pub section: String,
    pub url: String,
    pub find: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Hit {
    pub title: String,
    pub section: String,
    pub url: String,
    pub find: String,
    pub snippet: String,
}

struct Entry {
    doc: Doc,
    title: String,
    text: String,
}

pub struct Index(Vec<Entry>);

const BEFORE: usize = 60;
const LENGTH: usize = 200;

impl Index {
    pub fn new(docs: Vec<Doc>) -> Self {
        Index(
            docs.into_iter()
                .map(|doc| Entry {
                    title: fold(&doc.title),
                    text: fold(&doc.text),
                    doc,
                })
                .collect(),
        )
    }

    pub fn search(&self, query: &str, limit: usize) -> Vec<Hit> {
        let query = fold(query);
        let words: Vec<&str> = query
            .split_whitespace()
            .filter(|w| w.chars().any(char::is_alphanumeric))
            .collect();
        if words.is_empty() {
            return Vec::new();
        }
        let phrase = words.join(" ");
        let mut found: Vec<(u8, &Entry)> = self
            .0
            .iter()
            .filter(|e| {
                words
                    .iter()
                    .all(|w| e.title.contains(w) || e.text.contains(w))
            })
            .map(|e| {
                let rank = if e.title == phrase {
                    0
                } else if words.iter().all(|w| e.title.contains(w)) {
                    1
                } else {
                    2
                };
                (rank, e)
            })
            .collect();
        found.sort_by_key(|(rank, _)| *rank);
        found
            .into_iter()
            .take(limit)
            .map(|(_, e)| e.hit(&words))
            .collect()
    }
}

impl Entry {
    fn hit(&self, words: &[&str]) -> Hit {
        let at = words.iter().find_map(|w| self.text.find(w)).unwrap_or(0);
        // Folding keeps one character per character, so count characters, not bytes.
        let start = self.text[..at].chars().count().saturating_sub(BEFORE);
        let mut chars = self.doc.text.chars().skip(start);
        let mut snippet: String = chars.by_ref().take(LENGTH).collect();
        if start > 0 {
            snippet.insert(0, '…');
        }
        if chars.next().is_some() {
            snippet.push('…');
        }
        Hit {
            title: self.doc.title.clone(),
            section: self.doc.section.clone(),
            url: self.doc.url.clone(),
            find: self.doc.find.clone(),
            snippet,
        }
    }
}

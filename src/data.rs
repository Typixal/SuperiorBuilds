//! Builds the data tables from the extracted pack files.
use crate::text::{clean, html_to_text, title_case};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Default, Serialize)]
pub struct Table {
    pub id: String,
    pub title: String,
    pub note: String,
    /// Column holding each row's own name.
    pub name: String,
    /// Columns offered as drop-down filters.
    pub filters: Vec<String>,
    /// Columns shown only when a row is opened.
    pub details: Vec<String>,
    pub columns: Vec<String>,
    pub rows: Vec<Vec<String>>,
}

fn list(names: &[&str]) -> Vec<String> {
    names.iter().map(|n| n.to_string()).collect()
}

fn table(id: &str, title: &str, note: &str, columns: &[&str], rows: Vec<Vec<String>>) -> Table {
    Table {
        id: id.into(),
        title: title.into(),
        note: note.into(),
        name: columns[0].into(),
        filters: Vec::new(),
        details: Vec::new(),
        columns: list(columns),
        rows,
    }
}

#[derive(Deserialize)]
struct Class {
    name: String,
    skills: Vec<Skill>,
}
#[derive(Deserialize)]
struct Skill {
    name: String,
    #[serde(rename = "type")]
    kind: String,
    description: Vec<String>,
    ranks: Vec<String>,
    perks: Vec<Perk>,
}
#[derive(Deserialize)]
struct Perk {
    rank: Option<u32>,
    name: String,
    text: String,
}
pub fn skills(codex: &str) -> Result<Table, String> {
    let classes: Vec<Class> =
        serde_json::from_str(codex).map_err(|e| format!("class data: {e}"))?;
    let mut rows = Vec::new();
    for class in &classes {
        for s in &class.skills {
            let perks: Vec<String> = s
                .perks
                .iter()
                .map(|p| match p.rank {
                    Some(r) => format!("{} (rank {r}): {}", p.name, p.text),
                    None => format!("{}: {}", p.name, p.text),
                })
                .collect();
            rows.push(vec![
                class.name.clone(),
                s.name.clone(),
                s.kind.clone(),
                s.description.join("\n"),
                s.ranks.join("\n"),
                perks.join("\n"),
            ]);
        }
    }
    Ok(Table {
        name: "Skill".into(),
        filters: list(&["Class", "Type"]),
        details: list(&["Ranks", "Perks"]),
        ..table(
        "skills",
        "Class skills",
        "Text and numbers for Superior v2.0.4, skills version 0.1.5.",
        &["Class", "Skill", "Type", "Effect", "Ranks", "Perks"],
        rows,
        )
    })
}

pub fn passives(txt: &str) -> Table {
    let rows = txt
        .lines()
        .filter_map(|l| {
            let p: Vec<&str> = l.splitn(4, " | ").collect();
            let [kind, tree, name, text] = p[..] else {
                return None;
            };
            let (effect, nodes) = match text.rsplit_once(" x") {
                Some((e, n)) if !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit()) => (e, n),
                _ => (text, "1"),
            };
            Some(vec![
                clean(name),
                title_case(kind),
                title_case(tree),
                clean(effect),
                nodes.to_string(),
            ])
        })
        .collect();
    let t = table(
        "passives",
        "Damage passives",
        "Damage-related nodes of the passive tree in Superior v2.0.4. Nodes is how many copies the tree has.",
        &["Passive", "Type", "Tree", "Effect", "Nodes"],
        rows,
    );
    Table {
        filters: list(&["Type", "Tree"]),
        ..t
    }
}

pub fn multipliers(txt: &str) -> Table {
    let mut group = "";
    let mut rows = Vec::new();
    for l in txt.lines() {
        if let Some(g) = l.strip_prefix("===== ") {
            group = match g.trim() {
                "passive_effects" => "Passive tree",
                "abilities" => "Class skill",
                "mastery_effects" => "Weapon mastery",
                other => other,
            };
            continue;
        }
        let p: Vec<&str> = l.splitn(3, " | ").collect();
        let [source, kind, rule] = p[..] else {
            continue;
        };
        let kind = kind.replace('_', " ");
        rows.push(vec![
            title_case(source.trim_start_matches("mandala_")),
            group.to_string(),
            kind[..1].to_uppercase() + &kind[1..],
            rule.to_string(),
        ]);
    }
    let t = table(
        "multipliers",
        "Damage multipliers",
        "Rules as written in the files of Superior v2.0.4. Increases add together; \"more\" and \"multiply\" are separate multipliers. A $name is a value set elsewhere in the same file.",
        &["Source", "Group", "Kind", "Rule"],
        rows,
    );
    Table {
        filters: list(&["Group", "Kind"]),
        ..t
    }
}

pub fn beams(html: &str) -> Table {
    let rows = html
        .split("<tr>")
        .filter(|r| r.contains("superior_lib:greater_"))
        .map(|r| {
            r.split("<td>")
                .skip(1)
                .map(|c| html_to_text(c.split("</td>").next().unwrap_or("")))
                .collect::<Vec<_>>()
        })
        .filter(|r| r.len() == 3 && r[1].ends_with("_beam"))
        .collect();
    table(
        "beams",
        "Greater Beams",
        "All 12 have the same damage numbers. Only school and side effect differ.",
        &["Beam", "ID", "Effect on hit"],
        rows,
    )
}

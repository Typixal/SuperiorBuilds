//! Holds the embedded content and answers every request the page makes.
use crate::data::{self, Table};
use crate::search::{Doc, Index};
use crate::text::html_to_text;
use crate::builder::{api, catalog::Catalog};
use serde_json::{json, Value};
use std::borrow::Cow;

/// Only the site's own files may load, so nothing is sent to other sites. No other site may show the app in a frame.
/// `unsafe-eval` is for the engine and the weapon damage calculator in the All Builds page.
pub const CSP: &str = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";

const HTML: &str = "text/html; charset=utf-8";
const JSON: &str = "application/json";
const SEARCH_LIMIT: usize = 80;
/// More than a browser keeps for one site.
const BODY_LIMIT: usize = 12_000_000;

const SHELL: &str = include_str!("../ui/index.html");
/// The browser engine does not carry the page that runs it.
#[cfg(target_arch = "wasm32")]
pub const UI: [(&str, &str, &str); 0] = [];
#[cfg(not(target_arch = "wasm32"))]
pub const UI: [(&str, &str, &str); 9] = [
    ("/ui/app.css", "text/css; charset=utf-8", include_str!("../ui/app.css")),
    ("/ui/app.js", SCRIPT, include_str!("../ui/app.js")),
    ("/ui/builder.js", SCRIPT, include_str!("../ui/builder.js")),
    ("/ui/dom.js", SCRIPT, include_str!("../ui/dom.js")),
    ("/ui/engine.js", SCRIPT, include_str!("../ui/engine.js")),
    ("/ui/logic.js", SCRIPT, include_str!("../ui/logic.js")),
    ("/ui/pictures.js", SCRIPT, include_str!("../ui/pictures.js")),
    ("/ui/saves.js", SCRIPT, include_str!("../ui/saves.js")),
    ("/ui/worker.js", SCRIPT, include_str!("../ui/worker.js")),
];
#[cfg(not(target_arch = "wasm32"))]
const SCRIPT: &str = "text/javascript; charset=utf-8";
const THEME: &str = include_str!("../ui/theme.css");
const CODEX_HTML: &str = include_str!("../content/codex/index.html");
const CODEX_SITE_JSON: &str = include_str!("../content/codex/classes.json");
const CODEX_JSON: &str = include_str!("../content/data/codex_classes.json");
const CODEX_BUILDS: &str = include_str!("../content/data/codex_builds.md");
const GLOSSARY: &str = include_str!("../content/data/glossary.json");
const PASSIVES: &str = include_str!("../content/data/passives.txt");
const MULTIPLIERS: &str = include_str!("../content/data/multipliers.txt");

const BUILDER_URL: &str = "/builder";
const CODEX_URL: &str = "/codex/index.html";
const BUILDS_URL: &str = "/pages/all-builds.html";

struct Page {
    url: &'static str,
    title: &'static str,
    html: &'static str,
}

const MAX_DAMAGE: Page = Page {
    url: "/pages/max-damage.html",
    title: "Max Damage",
    html: include_str!("../content/pages/max-damage.html"),
};
const GUIDES: [Page; 4] = [
    MAX_DAMAGE,
    Page {
        url: "/pages/max-spell.html",
        title: "Max Spell Damage",
        html: include_str!("../content/pages/max-spell.html"),
    },
    Page {
        url: BUILDS_URL,
        title: "All Builds",
        html: crate::builder::catalog::GUIDE,
    },
    Page {
        url: "/pages/commands.html",
        title: "Testing Commands",
        html: include_str!("../content/pages/commands.html"),
    },
];

pub struct Response {
    pub status: u16,
    pub mime: &'static str,
    pub body: Cow<'static, [u8]>,
}

pub struct App {
    pages: Vec<(&'static str, String)>,
    tables: Vec<Table>,
    index: Index,
}

impl Default for App {
    fn default() -> Self {
        Self::new()
    }
}

impl App {
    /// Panics only if the content built into the program is broken, which the tests cover.
    pub fn new() -> Self {
        let tables = vec![
            data::skills(CODEX_JSON).expect("embedded class data"),
            data::passives(PASSIVES),
            data::multipliers(MULTIPLIERS),
            data::beams(MAX_DAMAGE.html),
        ];
        let mut docs = Vec::new();
        for g in GUIDES {
            guide_docs(&g, &mut docs);
        }
        codex_docs(&mut docs);
        tables.iter().for_each(|t| table_docs(t, &mut docs));
        build_guide_docs(&mut docs);
        let pages = GUIDES
            .iter()
            .map(|g| (g.url, g.html))
            .chain([(CODEX_URL, CODEX_HTML)]);
        let pages = pages.map(|(url, html)| (url, themed(html))).collect();
        App {
            pages,
            tables,
            index: Index::new(docs),
        }
    }

    /// Answers any request. Only the builder takes anything but GET.
    pub fn handle(&self, method: &str, path_and_query: &str, body: &[u8]) -> Response {
        match (method, path_and_query.strip_prefix("/api/builder/")) {
            ("GET", _) => self.serve(path_and_query),
            ("POST", Some(_)) if body.len() > BODY_LIMIT => answer((413, json!({"error": "That is too large."}))),
            ("POST", Some(path)) => answer(api::post(path, body)),
            _ => answer((405, json!({"error": "Not allowed"}))),
        }
    }

    pub fn serve(&self, path_and_query: &str) -> Response {
        let (path, query) = path_and_query
            .split_once('?')
            .unwrap_or((path_and_query, ""));
        if let Some((_, html)) = self.pages.iter().find(|(url, _)| *url == path) {
            return Response {
                status: 200,
                mime: HTML,
                body: Cow::Owned(html.clone().into_bytes()),
            };
        }
        if let Some(path) = path.strip_prefix("/api/builder/") {
            return answer(api::get(path));
        }
        if let Some((_, mime, text)) = UI.iter().find(|(url, ..)| *url == path) {
            return ok(mime, text);
        }
        match path {
            // The builder is drawn by the shell itself.
            "/" | BUILDER_URL => ok(HTML, SHELL),
            "/codex/classes.json" => ok(JSON, CODEX_SITE_JSON),
            "/api/nav" => ok_json(&nav()),
            "/api/classes" => ok_json(&classes()),
            "/api/search" => {
                let q = query
                    .split('&')
                    .find_map(|p| p.strip_prefix("q="))
                    .unwrap_or("");
                ok_json(&self.index.search(&url_decode(q), SEARCH_LIMIT))
            }
            _ => match path
                .strip_prefix("/api/table/")
                .and_then(|id| self.tables.iter().find(|t| t.id == id))
            {
                Some(t) => ok_json(t),
                None => Response {
                    status: 404,
                    mime: "text/plain",
                    body: Cow::Borrowed(b"Not found"),
                },
            },
        }
    }
}

fn answer((status, body): api::Answer) -> Response {
    Response {
        status,
        ..ok_json(&body)
    }
}

/// Item and skill pictures, by number. They are kept as base64 text in the guide data,
/// and the site serves them as files.
pub fn pictures() -> Vec<Vec<u8>> {
    (0..).map_while(|n| Catalog::get().icon(n)).map(|text| {
        let url_safe: String = text.trim_end_matches('=').chars().map(|c| match c {
            '+' => '-',
            '/' => '_',
            c => c,
        }).collect();
        crate::builder::code::from_base64(&url_safe).expect("embedded picture")
    }).collect()
}

/// Every page that is a file of its own on the site.
pub fn files() -> Vec<&'static str> {
    GUIDES.iter().map(|g| g.url).chain([CODEX_URL, "/codex/classes.json"]).chain(UI.iter().map(|(url, ..)| *url)).chain(["/"]).collect()
}

/// Tabs and their pages.
fn nav() -> Value {
    let page = |title: &str, url: String| json!({"title": title, "url": url});
    let builds = |title: &str, tab: &str| page(title, format!("{BUILDS_URL}#{tab}"));
    let codex = |title: &str, tab: &str| page(title, format!("{CODEX_URL}#{tab}"));
    let table = |title: &str, id: &str| page(title, format!("/api/table/{id}"));
    json!([
        {"title": "Builder", "items": [
            page("Make a build", BUILDER_URL.into()),
            page("Combo library", "/api/builder/combos".into()),
        ]},
        {"title": "Guides", "items": [
            page("Max damage", "/pages/max-damage.html".into()),
            page("Max spell damage", "/pages/max-spell.html".into()),
            page("Testing commands", "/pages/commands.html".into()),
        ]},
        {"title": "Builds", "items": [
            builds("Build for each class", "builds"),
            builds("Class pairs", "pairs"),
            builds("How it works", "start"),
            builds("Seven Curses", "curses"),
            builds("Passive tree", "tree"),
        ]},
        {"title": "Classes", "items": [
            codex("All classes", "all"),
            codex("Combos", "combos"),
            codex("Codex builds", "builds"),
        ]},
        {"title": "Items", "items": [
            builds("Gear", "gear"),
            builds("Spells", "spells"),
            builds("Materials and gems", "mats"),
        ]},
        {"title": "Data", "items": [
            table("Class skills", "skills"),
            table("Damage passives", "passives"),
            table("Damage multipliers", "multipliers"),
            table("Greater Beams", "beams"),
            builds("Glossary", "terms"),
        ]},
    ])
}

fn classes() -> Value {
    parse(CODEX_SITE_JSON)
        .iter()
        .filter(|c| c["k"] == "c")
        .map(|c| json!({"id": c["id"], "name": c["n"], "role": c["role"], "color": c["col"]}))
        .collect()
}

/// Adds the app's look after the page's own styles, so it wins.
fn themed(html: &str) -> String {
    html.replacen("</head>", &format!("<style>{THEME}</style></head>"), 1)
}

fn ok(mime: &'static str, body: &'static str) -> Response {
    Response {
        status: 200,
        mime,
        body: Cow::Borrowed(body.as_bytes()),
    }
}

fn ok_json(v: &impl serde::Serialize) -> Response {
    Response {
        status: 200,
        mime: JSON,
        body: Cow::Owned(serde_json::to_vec(v).expect("plain data")),
    }
}

fn url_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        let hex = |n: usize| b.get(n).and_then(|c| (*c as char).to_digit(16));
        match (b[i], hex(i + 1), hex(i + 2)) {
            (b'%', Some(h), Some(l)) => {
                out.push((h * 16 + l) as u8);
                i += 2;
            }
            (b'+', ..) => out.push(b' '),
            (c, ..) => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// One entry per heading, so a result opens at the right place.
fn guide_docs(g: &Page, docs: &mut Vec<Doc>) {
    let body = g.html.split_once("<body").map_or(g.html, |(_, b)| b);
    for part in body.replace("<h3", "<h2").split("<h2").skip(1) {
        let Some((tag, rest)) = part.split_once('>') else {
            continue;
        };
        let Some((heading, text)) = rest.split_once("</h") else {
            continue;
        };
        let heading = html_to_text(heading);
        if heading.is_empty() || heading.contains("${") {
            continue; // a template inside a script, not a real heading
        }
        let id = tag
            .split_once("id=\"")
            .and_then(|(_, r)| r.split_once('"'))
            .map(|(id, _)| format!("#{id}"));
        docs.push(Doc {
            section: g.title.into(),
            url: format!("{}{}", g.url, id.unwrap_or_default()),
            find: heading.clone(),
            title: heading,
            text: html_to_text(text.split_once('>').map_or("", |(_, t)| t)),
        });
    }
}

fn parse(json: &str) -> Vec<Value> {
    serde_json::from_str(json).expect("embedded data")
}

fn text(v: &Value) -> String {
    v.as_str().unwrap_or("").to_string()
}

fn sentences(parts: &[String]) -> String {
    parts
        .iter()
        .filter(|p| !p.is_empty())
        .cloned()
        .collect::<Vec<_>>()
        .join(". ")
}

/// Every piece of text inside a JSON value.
fn all_text(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Array(a) => sentences(&a.iter().map(all_text).collect::<Vec<_>>()),
        Value::Object(o) => sentences(&o.values().map(all_text).collect::<Vec<_>>()),
        _ => String::new(),
    }
}

fn codex_docs(docs: &mut Vec<Doc>) {
    for mut c in parse(CODEX_JSON) {
        let names = c["skills"].as_array().map(|s| {
            s.iter()
                .map(|x| text(&x["name"]))
                .collect::<Vec<_>>()
                .join(", ")
        });
        let (id, title) = (text(&c["id"]), text(&c["name"]));
        c["skills"] = Value::Null;
        docs.push(Doc {
            text: format!("{}. Skills: {}", all_text(&c), names.unwrap_or_default()),
            section: "Class Codex".into(),
            url: format!("{CODEX_URL}#{id}"),
            find: String::new(),
            title,
        });
    }
    for part in CODEX_BUILDS.split("\n## ").skip(1) {
        let (heading, body) = part.split_once('\n').unwrap_or((part, ""));
        let title = heading
            .trim_start_matches(|c: char| c.is_ascii_digit() || c == '.' || c == ' ')
            .trim()
            .to_string();
        docs.push(Doc {
            find: title.split(':').next().unwrap_or("").into(),
            title,
            section: "Codex builds".into(),
            url: format!("{CODEX_URL}#builds"),
            text: body.split_whitespace().collect::<Vec<_>>().join(" "),
        });
    }
    for t in parse(GLOSSARY) {
        let title = text(&t["name"]);
        docs.push(Doc {
            find: title.clone(),
            title,
            section: "Glossary".into(),
            url: format!("{BUILDS_URL}#terms"),
            text: text(&t["text"]),
        });
    }
}

fn table_docs(t: &Table, docs: &mut Vec<Doc>) {
    let name = t.columns.iter().position(|c| *c == t.name).unwrap_or(0);
    for r in &t.rows {
        let rest: Vec<&str> = r
            .iter()
            .enumerate()
            .filter(|(i, _)| *i != name)
            .map(|(_, c)| c.as_str())
            .collect();
        docs.push(Doc {
            title: r[name].clone(),
            find: r[name].clone(),
            section: t.title.clone(),
            url: format!("/api/table/{}", t.id),
            text: rest.join(". ").replace('\n', " "),
        });
    }
}

/// The All Builds page draws itself from a data block, so search reads that block.
fn build_guide_docs(docs: &mut Vec<Doc>) {
    let html = GUIDES[2].html;
    let json = html
        .split_once("<script id=\"data\" type=\"application/json\">")
        .and_then(|(_, r)| r.split_once("</script>"))
        .map(|(j, _)| j)
        .expect("build guide data");
    let d: Value = serde_json::from_str(json).expect("build guide data");
    let list = |k: &str| d[k].as_array().cloned().unwrap_or_default();
    let mut add = |section: &str, tab: &str, title: String, find: String, text: String| {
        docs.push(Doc {
            title,
            section: section.into(),
            url: format!("{BUILDS_URL}#{tab}"),
            find,
            text,
        })
    };
    for b in list("bd") {
        let tab = format!("builds/{}", text(&b["c"]));
        add(
            "Builds",
            &tab,
            text(&b["name"]),
            String::new(),
            all_text(&b),
        );
    }
    for i in list("it") {
        let name = text(&i[1]);
        let body = sentences(&[
            text(&i[4]),
            text(&i[2]),
            all_text(&i[11]),
            all_text(&i[12]),
            text(&i[0]),
        ]);
        add("Gear", "gear", name.clone(), name, body);
    }
    for s in list("sp") {
        let name = text(&s[1]);
        let body = sentences(&[
            format!("{} school", text(&s[2])),
            text(&s[4]),
            text(&s[10]),
            text(&s[0]),
        ]);
        add("Spells", "spells", name.clone(), name, body);
    }
    for m in list("mt") {
        let name = text(&m[0]);
        let body = format!(
            "Weapon material. Hardness {}, density {}, flexibility {}, durability {}",
            m[1], m[2], m[3], m[4]
        );
        add("Materials", "mats", name.clone(), name, body);
    }
    for g in d["gm"].as_object().into_iter().flat_map(|o| o.values()) {
        let name = text(&g[0]);
        add("Gems", "mats", name.clone(), name, all_text(&g[1]));
    }
}

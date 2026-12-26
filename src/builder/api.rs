//! Answers the builder page's requests.
use super::analysis::{analyse, combo_build, combos, guide_build};
use super::catalog::Catalog;
use super::code::{decode, encode};
use super::dps::{quick, report, written};
use super::export::discord;
use super::model::*;
use super::rules::{cost, warnings};
use super::stats::{gear_kinds, BASES};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Map, Value};

/// Status and JSON body.
pub type Answer = (u16, Value);

const RARITIES: [&str; 6] = ["common", "uncommon", "rare", "epic", "mythic", "ancient"];

fn error(status: u16, text: &str) -> Answer {
    (status, json!({ "error": text }))
}

fn read<T: DeserializeOwned>(body: &[u8]) -> Result<T, Answer> {
    // Lists also read as structs, field by field, which no page ever sends.
    if body.iter().find(|b| !b.is_ascii_whitespace()) != Some(&b'{') {
        return Err(error(400, "The request could not be read."));
    }
    serde_json::from_slice(body).map_err(|e| error(400, &format!("The request could not be read ({e}).")))
}

/// Missing fields get defaults, so without this check any object would read as an empty build.
fn read_build(body: &[u8]) -> Result<Build, Answer> {
    let v: Value = read(body)?;
    if v.get("classes").is_none() {
        return Err(error(400, "That is not a build."));
    }
    serde_json::from_value(v).map(Build::within_limits).map_err(|e| error(400, &format!("The build could not be read ({e}).")))
}

/// `path` is what follows `/api/builder/`.
pub fn get(path: &str) -> Answer {
    let c = Catalog::get();
    let found = |b: Option<Build>| b.map_or(error(404, "Not found"), |b| (200, json!(b)));
    match path.split_once('/').unwrap_or((path, "")) {
        ("catalog", "") => (200, catalog(c)),
        ("new", "") => (200, json!(Build::new())),
        ("start", id) => found(c.starter(id)),
        ("guide", id) => found(guide_build(id)),
        ("combos", "") => (200, json!(combos(c))),
        ("combos", n) => found(n.parse().ok().and_then(|n| combo_build(c, n))),
        _ => error(404, "Not found"),
    }
}

/// Saved builds, which the page keeps. One that cannot be read must not hide the others.
#[derive(Deserialize)]
struct Saved {
    builds: Vec<Value>,
}

fn as_build(v: Value) -> Option<Build> {
    v.get("classes")?;
    serde_json::from_value(v).ok().map(Build::within_limits)
}

#[derive(Deserialize)]
struct Pasted {
    text: String,
}

pub fn post(path: &str, body: &[u8]) -> Answer {
    let c = Catalog::get();
    let answer = || -> Result<Value, Answer> {
        let failed = |e: String| error(400, &e);
        Ok(match path {
            "evaluate" => {
                let b = read_build(body)?;
                let r = report(c, &b);
                json!({ "analysis": analyse(c, &b, &r), "warnings": warnings(c, &b), "cost": cost(&b), "report": r })
            }
            "rank" => rank(c, read(body)?).ok_or(error(400, "Nothing to rank there."))?,
            "export" => {
                let b = read_build(body)?;
                let r = report(c, &b);
                json!({ "code": encode(&b), "parts": discord(c, &b, &r, &analyse(c, &b, &r)) })
            }
            "import" => {
                let d = decode(c, &read::<Pasted>(body)?.text).map_err(failed)?;
                json!({ "build": d.build, "skipped": d.skipped })
            }
            "summary" => {
                let row = |v: Value| {
                    let id = v["id"].clone();
                    let Some(b) = as_build(v) else { return json!({ "id": id, "damaged": true }) };
                    let classes: Vec<&str> = b.classes.iter().map(|p| p.id.as_str()).collect();
                    json!({ "id": b.id, "name": b.name, "classes": classes, "dps": quick(c, &b), "target": b.target.name })
                };
                json!({ "builds": read::<Saved>(body)?.builds.into_iter().map(row).collect::<Vec<_>>() })
            }
            // Fills in what older versions did not write yet, and leaves out what is not a build.
            "tidy" => {
                let all = read::<Saved>(body)?.builds;
                let count = all.len();
                let builds: Vec<Build> = all.into_iter().filter_map(as_build).collect();
                json!({ "skipped": count - builds.len(), "builds": builds })
            }
            _ => return Err(error(404, "Not found")),
        })
    };
    match answer() {
        Ok(v) => (200, v),
        Err(e) => e,
    }
}

fn catalog(c: &Catalog) -> Value {
    let mut v = json!(c);
    v["targets"] = json!(Target::presets());
    v["rarities"] = json!(RARITIES);
    write_out(&mut v);
    for (k, class) in v["classes"].as_array_mut().into_iter().flatten().zip(&c.classes) {
        for (s, skill) in k["skills"].as_array_mut().into_iter().flatten().zip(&class.skills) {
            s["options"] = json!(skill.options());
        }
    }
    v["weapons"] = json!(c.weapons());
    let mut names: Vec<&str> = BASES.iter().map(|(a, _)| *a).collect();
    names.extend(c.items.iter().flat_map(|i| &i.stats).map(|s| s.attr.as_str()));
    names.extend(c.affixes.iter().map(|a| a.attr.as_str()));
    names.extend(c.small.iter().map(|a| a.attr.as_str()));
    names.sort_unstable();
    names.dedup();
    v["attributes"] = json!(names);
    v
}

/// Adds a readable `text` to every bonus, so the page never has to know which stats are percentages.
fn write_out(v: &mut Value) {
    match v {
        Value::Array(a) => a.iter_mut().for_each(write_out),
        Value::Object(o) => {
            o.values_mut().for_each(write_out);
            let op = o.get("op").and_then(|op| serde_json::from_value::<Op>(op.clone()).ok());
            let (Some(op), Some(Value::String(attr))) = (op, o.get("attr").cloned()) else { return };
            let line = |v: &Value| match v {
                Value::Array(a) => {
                    let ends: Vec<String> = a.iter().filter_map(Value::as_f64).map(|n| written(&attr, op, n)).collect();
                    format!("{} {attr}", ends.join(" to "))
                }
                v => format!("{} {attr}", written(&attr, op, v.as_f64().unwrap_or(0.0))),
            };
            if let Some(n) = o.get("v").filter(|n| n.is_number()) {
                let text = line(n);
                o.insert("text".into(), json!(text));
            } else if let Some(Value::Object(values)) = o.get("values") {
                let all: Map<String, Value> = values.iter().map(|(rarity, v)| (rarity.clone(), json!(line(v)))).collect();
                o.insert("text".into(), Value::Object(all));
            }
        }
        _ => {}
    }
}

/// Where a new choice would go.
#[derive(Deserialize)]
#[serde(default)]
#[derive(Default)]
struct Place {
    /// `weapon`, `offhand`, `armor`, `curio`, `spell`, `passive`, `affix`, `gem`, `modular` or `material`.
    kind: String,
    /// Which armor piece or curio, or which entry is being replaced.
    n: usize,
    /// For affixes and gems: `weapon`, `offhand`, `armor` or `curio`.
    on: String,
    rarity: String,
    /// For materials: the slot keys that lead to the part, or the whole weapon at once.
    path: Vec<String>,
    whole: bool,
    /// For modular weapons: what to make them of.
    material: String,
}

#[derive(Deserialize)]
struct Ask {
    build: Build,
    place: Place,
}

fn gear_at<'a>(b: &'a mut Build, on: &str, n: usize) -> Option<&'a mut Gear> {
    match on {
        "weapon" => Some(&mut b.weapon),
        "offhand" => Some(&mut b.offhand),
        "armor" => b.armor.get_mut(n),
        "curio" => b.curios.get_mut(n).map(|k| &mut k.gear),
        _ => None,
    }
}

/// How much each choice would change the damage per second.
fn rank(c: &Catalog, ask: Ask) -> Option<Value> {
    let Ask { build, place } = ask;
    let build = build.within_limits();
    let now = quick(c, &build);
    let mut gains = Map::new();
    let mut b = build.clone();
    let mut note = |id: &str, b: &Build| {
        gains.insert(id.into(), json!(quick(c, b) - now));
    };
    match place.kind.as_str() {
        kind @ ("weapon" | "offhand" | "armor" | "curio") => {
            let slot = build.curios.get(place.n).map(|k| k.slot.clone());
            let fits = c.items.iter().filter(|i| match kind {
                "weapon" => ["Weapon", "Tool"].contains(&i.category.as_str()),
                "offhand" => ["Weapon", "Shield", "Tool"].contains(&i.category.as_str()),
                "armor" => ARMOR.get(place.n).is_some_and(|a| *a == i.kind),
                _ => slot.as_ref().is_some_and(|s| i.slots.contains(s)),
            });
            for i in fits {
                let g = gear_at(&mut b, kind, place.n)?;
                g.parts = None;
                g.item = i.id.clone();
                note(&i.id, &b);
            }
        }
        "modular" => {
            for w in c.weapons() {
                let g = gear_at(&mut b, &place.on, 0)?;
                g.item.clear();
                g.parts = Some(c.with_material(&w.part, &place.material));
                note(&w.id, &b);
            }
        }
        "gem" | "affix" => {
            let name = match place.on.as_str() {
                "weapon" => "Weapon".to_string(),
                "offhand" => "Offhand".into(),
                "armor" => ARMOR.get(place.n)?.to_string(),
                _ => c.slot_name(&build.curios.get(place.n)?.slot),
            };
            let kinds = gear_kinds(c, &name, gear_at(&mut b, &place.on, place.n)?);
            let fits = |f: &[String]| f.is_empty() || f.iter().any(|f| kinds.contains(&f.as_str()));
            let ids: Vec<&String> = if place.kind == "gem" {
                c.gems.iter().filter(|g| g.bonuses.iter().any(|r| fits(&r.fits))).map(|g| &g.id).collect()
            } else {
                c.affixes.iter().filter(|a| fits(&a.fits)).map(|a| &a.id).collect()
            };
            for id in ids {
                let g = gear_at(&mut b, &place.on, place.n)?;
                let list = if place.kind == "gem" { &mut g.gems } else { &mut g.affixes };
                list.push(Upgrade { id: id.clone(), rarity: place.rarity.clone() });
                note(id, &b);
                let g = gear_at(&mut b, &place.on, place.n)?;
                if place.kind == "gem" { &mut g.gems } else { &mut g.affixes }.pop();
            }
        }
        "spell" => {
            for s in c.spells.iter().filter(|s| s.formula.is_some() || s.id.contains("_beam")) {
                b.spells.push(SpellPick { id: s.id.clone(), level: s.max.max(1), hits: 1.0 });
                note(&s.id, &b);
                b.spells.pop();
            }
        }
        "passive" => {
            for n in &c.passives {
                b.passives.push(Passive { code: n.code.clone(), choice: 0 });
                note(&n.code, &b);
                b.passives.pop();
            }
        }
        "material" => {
            let start = gear_at(&mut b, if place.on == "offhand" { "offhand" } else { "weapon" }, 0)?.parts.clone()?;
            for m in &c.materials {
                let mut whole = start.clone();
                if place.whole {
                    whole = c.with_material(&start, &m.id);
                    if whole == start && !start.all().iter().any(|p| p.material == m.id) {
                        continue;
                    }
                } else {
                    let part = place.path.iter().try_fold(&mut whole, |p, key| p.slots.get_mut(key))?;
                    if !c.fits(&part.id, m) {
                        continue;
                    }
                    part.material = m.id.clone();
                }
                gear_at(&mut b, if place.on == "offhand" { "offhand" } else { "weapon" }, 0)?.parts = Some(whole);
                note(&m.id, &b);
            }
        }
        _ => return None,
    }
    Some(json!({ "now": now, "gains": gains }))
}

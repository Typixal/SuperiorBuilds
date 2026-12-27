//! Says what a build is good and bad at, and lists the combos worth trying.
use super::catalog::*;
use super::dps::{short, soft_cap, Report};
use super::model::*;
use super::stats::*;
use super::strengths::{self, Gives};
use crate::text::fold;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
pub struct Rating {
    pub name: String,
    /// 0 to 5.
    pub score: f64,
    pub why: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Synergy {
    pub name: String,
    /// Skills that start it, with their class.
    pub makers: Vec<String>,
    /// Skills that gain from it, with their class.
    pub users: Vec<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Analysis {
    pub ratings: Vec<Rating>,
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
    pub synergies: Vec<Synergy>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Combo {
    pub name: String,
    /// `Class pair`, `Mechanic`, `Class build` or `Guide build`.
    pub kind: String,
    /// Class ids.
    pub classes: Vec<String>,
    pub why: Vec<String>,
    pub strengths: Vec<String>,
    pub weaknesses: Vec<String>,
    /// The id of a guide build, by which the site can hide it. Empty for the others.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub guide: String,
}

/// How much of the best there is, from 0 to 5. The first bit adds most.
fn fill(worth: f64) -> f64 {
    halves(5.0 * (1.0 - (-2.0 * worth).exp()))
}
/// A little is still more than nothing.
fn some_of(score: f64, found: &[String]) -> f64 {
    if found.is_empty() { score } else { score.max(0.5) }
}
fn names(found: &[(String, f64)]) -> Vec<String> {
    found.iter().map(|(name, _)| name.clone()).collect()
}
fn sum(found: &[(String, f64)]) -> f64 {
    found.iter().map(|(_, worth)| worth).sum()
}
/// A stat of the fight, with buffs at their average.
fn stat(r: &Report, name: &str) -> f64 {
    r.stats.iter().find(|s| s.name == name).map_or(0.0, |s| s.value)
}

fn some(names: &[String]) -> String {
    match names {
        [] => String::new(),
        [a] => a.clone(),
        [a, b] => format!("{a} and {b}"),
        [a, b, rest @ ..] => format!("{a}, {b} and {} more", rest.len()),
    }
}

/// `need` or `needs`, to go with the list from `some`.
fn verb(names: &[String], plural: &str) -> String {
    match (names.len(), plural) {
        (1, "go") => "goes".into(),
        (1, v) => format!("{v}s"),
        (_, v) => v.into(),
    }
}

/// 0 to 5 on a scale where each step is a multiple of the one before.
fn grade(value: f64, zero: f64, five: f64) -> f64 {
    let v = (value.max(1e-9) / zero).ln() / (five / zero).ln() * 5.0;
    halves(v.clamp(0.0, 5.0))
}
fn halves(score: f64) -> f64 {
    (score * 2.0).round() / 2.0
}

pub fn analyse(c: &Catalog, b: &Build, r: &Report) -> Analysis {
    let s = Sheet::of(c, b);
    let mut a = Analysis::default();
    let (mut good, mut bad): (Vec<String>, Vec<String>) = (Vec::new(), Vec::new());

    // Damage. The scale fits the 25 class builds, which run from about 10 to 400.
    let damage = grade(r.dps, 8.0, 800.0);
    a.ratings.push(Rating { name: "Damage".into(), score: damage, why: format!("{} per second against {}", short(r.dps), b.target.name) });
    if let Some(top) = r.parts.first().filter(|p| p.share > 0.85 && r.parts.len() > 1) {
        good.push(format!("Simple to play: {} does {}% of the damage.", top.name, (top.share * 100.0).round()));
    }
    if r.burst > r.dps * 1.25 {
        good.push(format!("Strong opening: {} per second in the first ten seconds.", short(r.burst)));
    }

    // Staying alive.
    let armor = s.value("Armor");
    let dodge = (s.value("Dodge chance") + s.value("Evasion chance")).min(0.75);
    let health = s.value("Max health");
    let toughness = health * (1.0 + armor / 10.0) / (1.0 - dodge);
    a.ratings.push(Rating {
        name: "Toughness".into(),
        score: grade(toughness, 20.0, 600.0),
        why: format!("{} health, {} armor, {}% dodge", short(health), short(armor), (dodge * 100.0).round()),
    });
    if toughness > 200.0 {
        good.push(format!("Hard to kill: {} health behind {} armor.", short(health), short(armor)));
    }
    if toughness < 80.0 {
        bad.push(format!("Fragile: {} health and {} armor.", short(health), short(armor)));
    }
    if dodge >= 0.2 {
        good.push(format!("Dodges {}% of hits.", (dodge * 100.0).round()));
    }

    let steal = if r.weapon.kind == "melee" { stat(r, "Life steal") } else { 0.0 };
    let techniques: Vec<&str> = s.moves.iter().map(|m| m.name.as_str()).collect();
    let struck: f64 = r.parts.iter().filter(|p| p.name == r.weapon.name || techniques.contains(&p.name.as_str())).map(|p| p.dps).sum();
    let leech = strengths::found(c, b, Gives::Leech);
    let mut heals = strengths::found(c, b, Gives::Healing);
    // Share of max health that comes back each second.
    let healed = sum(&heals) + (steal + sum(&leech)) * struck / health.max(1.0);
    heals.extend(leech);
    let healing = names(&heals);
    let why = match (steal > 0.0, healing.is_empty()) {
        (true, _) => format!("Life steal {}%", (steal * 100.0).round()),
        (false, false) => some(&healing),
        _ => "No life steal and no healing skill".into(),
    };
    a.ratings.push(Rating { name: "Healing".into(), score: some_of(if healed > 0.0 { grade(healed, 0.002, 0.2) } else { 0.0 }, &healing), why });
    if steal > 0.0 {
        good.push(format!("Life steal turns {}% of its damage into health.", (steal * 100.0).round()));
    }
    match healing.is_empty() {
        true if steal <= 0.0 => bad.push("Nothing here heals. Bring food or a healer.".into()),
        false => good.push(format!("Heals through {}.", some(&healing))),
        _ => {}
    }

    // Moving and reaching.
    let moving = strengths::found(c, b, Gives::Mobility);
    let moves = names(&moving);
    let speed = match stat(r, "Movement speed") {
        v if v > 0.0 => v / 0.1,
        _ => 1.0,
    };
    let score = some_of(fill((speed - 1.0).max(0.0) + sum(&moving)), &moves);
    let why = if moves.is_empty() { format!("{}% movement speed", (speed * 100.0).round()) } else { some(&moves) };
    a.ratings.push(Rating { name: "Mobility".into(), score, why });
    if score >= 3.5 && !moves.is_empty() {
        good.push(format!("Moves well: {}.", some(&moves)));
    } else if score < 0.5 {
        bad.push("Slow: no dash, no leap and no extra movement speed.".into());
    }
    let ranged = r.weapon.kind != "melee";
    let gun = b.offhand.parts.is_some() && gear_kinds(c, "Offhand", &b.offhand).contains(&"firearm");
    let throws = b.weapon.parts.iter().flat_map(|p| p.all()).filter_map(|p| c.techniques.get(&p.id)).flatten().any(|t| t.shots > 0.0);
    let casts: f64 = r.spells.iter().map(|l| l.dps).sum();
    let casting_from_afar = casts > r.dps * 0.5 && is_focus(c, &b.weapon);
    let (score, why) = match () {
        _ if ranged => (4.5, r.weapon.name.clone()),
        _ if casting_from_afar => (4.5, "Most damage comes from spells".into()),
        _ if throws => (3.5, format!("{} can also be thrown", r.weapon.name)),
        _ if gun => (3.5, "A firearm in the other hand".into()),
        _ => (1.5, "Melee range".into()),
    };
    a.ratings.push(Rating { name: "Range".into(), score, why });
    if score < 2.0 {
        bad.push("Has to stand next to the target to do its damage.".into());
    }
    let holding = strengths::found(c, b, Gives::Control);
    let control = names(&holding);
    let score = some_of(fill(sum(&holding)), &control);
    let why = if control.is_empty() { "Nothing that stops enemies".into() } else { some(&control) };
    a.ratings.push(Rating { name: "Control".into(), score, why });
    if score >= 3.5 {
        good.push(format!("Holds enemies in place: {}.", some(&control)));
    }

    casting(c, b, &s, r, &mut good, &mut bad);
    wasted(&s, r, b, &mut bad);

    for set in &c.sets {
        let worn = set.items.iter().filter(|id| b.armor.iter().any(|g| &g.item == *id)).count();
        if worn == set.items.len() && worn > 0 {
            good.push(format!("Full armor set. {}", set.why));
        }
    }

    // What the skills start for each other.
    for m in &c.mechanics {
        let learned = |side: &[(String, Vec<String>)]| -> Vec<String> {
            let picked = |id: &str| b.classes.iter().find(|p| p.id == id);
            side.iter()
                .filter_map(|(id, skills)| Some((c.class(id)?, picked(id)?, skills)))
                .flat_map(|(class, p, skills)| {
                    let known = skills.iter().filter(|s| p.skills.iter().any(|(k, r)| *r > 0 && fold(k) == fold(s)));
                    known.map(|s| format!("{s} ({})", class.name)).collect::<Vec<_>>()
                })
                .collect()
        };
        let (makers, users) = (learned(&m.makers), learned(&m.users));
        if !makers.is_empty() && !users.is_empty() && (makers.len() > 1 || makers != users) {
            a.synergies.push(Synergy { name: m.name.clone(), makers, users });
        } else if makers.is_empty() && !users.is_empty() && !m.makers.is_empty() {
            let others: Vec<String> = m.makers.iter().filter_map(|(id, _)| Some(c.class(id)?.name.clone())).collect();
            bad.push(format!("{} {} {}, and nothing here starts it. {} can.", some(&users), verb(&users, "need"), m.name, some(&others)));
        }
    }
    a.synergies.sort_by_key(|s| std::cmp::Reverse(s.makers.len().min(3) + s.users.len().min(3)));
    if let Some(top) = a.synergies.first() {
        good.push(format!(
            "{}: {} {} it, and {} {} from it.",
            top.name,
            some(&top.makers),
            verb(&top.makers, "start"),
            some(&top.users),
            verb(&top.users, "gain")
        ));
    }
    for (n, x) in b.classes.iter().enumerate() {
        let Some(class) = c.class(&x.id) else { continue };
        for (id, why) in &class.pairs {
            if b.classes[n + 1..].iter().any(|y| &y.id == id) {
                good.push(format!("{} and {}: {why}", class.name, c.class(id).map_or(id.as_str(), |k| &k.name)));
            }
        }
    }
    if let Some(class) = b.classes.first().and_then(|p| c.class(&p.id)) {
        good.extend(class.strengths.iter().map(|t| sentence(t)));
        bad.extend(class.watch_out.iter().map(|t| sentence(t)));
    }
    if good.is_empty() {
        good.push("Nothing stands out yet. Pick a class or a weapon.".into());
    }
    a.strengths = good;
    a.weaknesses = bad;
    a
}

/// Whether the weapon is for casting, so that nobody has to come near. An empty hand casts too.
fn is_focus(c: &Catalog, weapon: &Gear) -> bool {
    match &weapon.parts {
        Some(p) => p.all().iter().any(|p| p.id == "blade_runic_conductor"),
        None => c.item(&weapon.item).is_none_or(|i| ["Staff", "Tome"].contains(&i.kind.as_str())),
    }
}

fn sentence(t: &str) -> String {
    format!("{}.", t.trim_end_matches('.'))
}

fn casting(c: &Catalog, b: &Build, s: &Sheet, r: &Report, good: &mut Vec<String>, bad: &mut Vec<String>) {
    if r.spells.is_empty() {
        return;
    }
    let cooldown = 2.0 - soft_cap(s.value("Cooldown reduction"));
    let short_on_mana = r.spells.iter().filter(|l| {
        let Some(sp) = c.spell(&l.id) else { return false };
        let free = 60.0 / (sp.cooldown.unwrap_or(1.0) * cooldown + sp.cast_ticks / 20.0).max(0.05);
        sp.formula.is_some() && l.casts > 0 && f64::from(l.casts) < free * 0.6 && sp.mana.unwrap_or(0.0) > 0.0
    });
    let names: Vec<String> = short_on_mana.map(|l| l.name.clone()).collect();
    if names.len() > r.spells.len() / 2 && s.value("Max mana") < 1000.0 {
        bad.push(format!("Runs short on mana: {} could be cast more often. Max mana and mana regeneration help.", some(&names)));
    } else if s.value("Max mana") >= 1000.0 {
        good.push(format!("Plenty of mana ({}).", short(s.value("Max mana"))));
    }
    // Power in a school none of the spells use.
    let schools: Vec<String> = b.spells.iter().filter_map(|p| c.spell(&p.id)).map(|s| format!("{} spell power", crate::text::title_case(&s.school))).collect();
    let mut lost: Vec<&str> = s.lines.iter().map(|l| l.bonus.attr.as_str()).filter(|a| a.ends_with(" spell power") && !schools.iter().any(|s| s == a)).collect();
    lost.sort_unstable();
    lost.dedup();
    if !lost.is_empty() && !schools.is_empty() {
        let lost: Vec<String> = lost.iter().map(|s| s.to_string()).collect();
        bad.push(format!("{} {} unused: no spell of that school.", some(&lost), verb(&lost, "go")));
    }
}

fn wasted(s: &Sheet, r: &Report, b: &Build, bad: &mut Vec<String>) {
    let has = |attr: &str| s.lines.iter().any(|l| l.bonus.attr == attr && l.bonus.v > 0.0);
    let ranged = r.weapon.kind != "melee";
    if has("Spell power") && b.spells.is_empty() {
        bad.push("Spell power goes unused: there are no spells in the build.".into());
    }
    if has("Attack damage") && ranged {
        bad.push("Attack damage goes unused: this weapon does not hit in melee.".into());
    }
    if !ranged && ["Arrow damage", "Ranged damage", "Firearm damage", "Thrown damage"].iter().any(|a| has(a)) {
        bad.push("Ranged damage goes unused: this is a melee weapon.".into());
    }
    if has("Critical damage") && r.weapon.crit_chance < 0.15 {
        bad.push(format!("Critical damage does little at {}% critical chance.", (r.weapon.crit_chance * 100.0).round()));
    }
    if r.weapon.crit_chance > 0.6 && r.weapon.crit_damage < 1.8 {
        bad.push("Crits often but not hard. Critical damage would add more than critical chance.".into());
    }
}

struct Entry {
    combo: Combo,
    picks: Vec<ClassPick>,
    weapon: String,
}

pub fn combos(c: &Catalog) -> Vec<Combo> {
    entries(c).into_iter().map(|e| e.combo).chain(guides().into_iter().map(Guide::combo)).collect()
}

/// A stage of the Max Damage or Max Spell Damage guide. `tools/guide_builds.py` writes them.
#[derive(Deserialize)]
struct Guide {
    id: String,
    why: Vec<String>,
    strengths: Vec<String>,
    weaknesses: Vec<String>,
    build: Build,
}

impl Guide {
    fn combo(self) -> Combo {
        Combo {
            name: self.build.name,
            kind: "Guide build".into(),
            classes: self.build.classes.into_iter().map(|p| p.id).collect(),
            why: self.why,
            strengths: self.strengths,
            weaknesses: self.weaknesses,
            guide: self.id,
        }
    }
}

fn guides() -> Vec<Guide> {
    serde_json::from_str(include_str!("../../content/data/builder/guide_builds.json")).expect("guide_builds")
}

/// One stage of a guide by its id, such as `beam-epic`.
pub fn guide_build(id: &str) -> Option<Build> {
    guides().into_iter().find(|g| g.id == id).map(|g| g.build)
}

/// The combo as a build, on top of its main class's gear.
pub fn combo_build(c: &Catalog, n: usize) -> Option<Build> {
    let mut all = entries(c);
    if n >= all.len() {
        return guides().into_iter().nth(n - all.len()).map(|g| g.build);
    }
    let e = all.swap_remove(n);
    let mut b = c.starter(&e.weapon)?;
    b.name = e.combo.name.clone();
    b.notes = e.combo.why.first().cloned().unwrap_or_default();
    if !e.picks.is_empty() {
        b.classes = e.picks;
    }
    Some(b)
}

fn entries(c: &Catalog) -> Vec<Entry> {
    let mut out = Vec::new();
    for p in list(&c.guide["pb"]) {
        let classes = texts(&p["c"]);
        // The full version comes last: "Berserker: Jörmungandr 5, Hati 3, plus 4 filler".
        let lines = list(&p["p"]).last().map(|p| texts(&p[2])).unwrap_or_default();
        let mut picks: Vec<ClassPick> = Vec::new();
        for line in &lines {
            let Some((class, skills)) = line.split_once(": ") else { continue };
            let Some(class) = c.classes.iter().find(|k| k.name == class) else { continue };
            let named: Vec<(String, u8)> = skills
                .split(", ")
                .filter_map(|s| s.rsplit_once(' ').and_then(|(n, r)| Some((n.to_string(), r.parse().ok()?))))
                .collect();
            let names: Vec<String> = named.iter().map(|(n, _)| n.clone()).collect();
            let mut pick = c.pick(&class.id, &names);
            for (skill, rank) in pick.skills.iter_mut() {
                // Skills only needed on the way to another one stay at rank 1.
                *rank = named.iter().find(|(n, _)| fold(n) == fold(skill)).map_or(1, |(_, r)| *r);
            }
            picks.push(pick);
        }
        picks.sort_by_key(|p| classes.iter().position(|c| *c == p.id));
        let weapon_text = text(&p["We"]);
        let first = |id: &&String| c.class(id).and_then(|k| weapon_text.find(&k.weapon)).unwrap_or(usize::MAX);
        out.push(Entry {
            weapon: classes.iter().min_by_key(first).cloned().unwrap_or_default(),
            picks,
            combo: Combo {
                name: text(&p["n"]),
                kind: "Class pair".into(),
                why: texts(&p["w"]),
                strengths: vec![sentence(&text(&p["tag"])), text(&p["B"])],
                weaknesses: vec![text(&p["W"])],
                classes,
                guide: String::new(),
            },
        });
    }
    for b in list(&c.guide["bd"]) {
        let main = text(&b["c"]);
        let combo: Vec<(String, String)> = list(&b["combo"]).map(|p| (text(&p[0]), text(&p[1]))).collect();
        let class = c.class(&main);
        out.push(Entry {
            combo: Combo {
                name: format!("{} ({})", text(&b["name"]), class.map_or(main.as_str(), |k| &k.name)),
                kind: "Class build".into(),
                classes: [main.clone()].into_iter().chain(combo.iter().map(|(id, _)| id.clone())).collect(),
                why: [text(&b["why"])].into_iter().chain(combo.into_iter().map(|(_, why)| why)).collect(),
                strengths: class.map(|k| k.strengths.iter().map(|t| sentence(t)).collect()).unwrap_or_default(),
                weaknesses: vec![text(&b["weak"])],
                guide: String::new(),
            },
            picks: Vec::new(),
            weapon: main,
        });
    }
    for m in &c.mechanics {
        // The class with the most skills on each side.
        let best = |side: &[(String, Vec<String>)], not: &str| side.iter().filter(|(id, _)| id != not).max_by_key(|(_, s)| s.len()).cloned();
        let Some(user) = best(&m.users, "") else { continue };
        let Some(maker) = best(&m.makers, &user.0) else { continue };
        let (Some(a), Some(z)) = (c.class(&maker.0), c.class(&user.0)) else { continue };
        let mut weaknesses = vec![sentence(z.watch_out.first().map_or("Untested", String::as_str))];
        if let Some(lock) = [a, z].iter().find(|k| !k.lock.is_empty()) {
            weaknesses.push(format!("{} is not open to everyone.", lock.name));
        }
        out.push(Entry {
            combo: Combo {
                name: format!("{}: {} and {}", m.name, a.name, z.name),
                kind: "Mechanic".into(),
                classes: vec![z.id.clone(), a.id.clone()],
                why: vec![format!("{} starts {} with {}. {} gains from it with {}.", a.name, m.name, some(&maker.1), z.name, some(&user.1))],
                strengths: z.strengths.iter().take(2).map(|t| sentence(t)).collect(),
                weaknesses,
                guide: String::new(),
            },
            picks: vec![c.pick(&z.id, &user.1), c.pick(&a.id, &maker.1)],
            weapon: z.id.clone(),
        });
    }
    out
}

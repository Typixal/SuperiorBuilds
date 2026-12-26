//! Adds up everything a build gives: each stat with where it came from, and each damage effect.
use super::buffs::*;
use super::catalog::*;
use super::expr::eval;
use super::model::*;
use crate::text::fold;
use serde::Serialize;
use std::collections::BTreeMap;

/// Starting values of the stats that do not start at zero.
/// Read from the pack: critical hits 5% and 150%. Vanilla: health, attack damage and speed.
pub const BASES: [(&str, f64); 46] = [
    ("Max health", 20.0),
    ("Max mana", 100.0),
    ("Attack damage", 1.0),
    ("Attack speed", 4.0),
    ("Critical chance", 0.05),
    ("Critical damage", 1.5),
    ("Spell power", 1.0),
    ("Spell crit chance", 1.0),
    ("Spell crit damage", 1.0),
    ("Cast speed", 1.0),
    ("Cooldown reduction", 1.0),
    ("Mana regen", 1.0),
    ("Movement speed", 0.1),
    ("Entity reach", 3.0),
    ("Draw speed", 1.0),
    ("Arrow damage", 1.0),
    ("Arrow velocity", 1.0),
    ("Ranged damage", 1.0),
    ("Ranged haste", 1.0),
    ("Thrown damage", 1.0),
    ("Bow damage", 1.0),
    ("Crossbow damage", 1.0),
    ("Firearm damage", 1.0),
    ("Fire rate", 1.0),
    ("Reload speed multiplier", 1.0),
    ("Firearm magazine capacity", 1.0),
    ("Headshot damage multiplier", 1.0),
    ("One handed melee damage", 1.0),
    ("Two handed melee damage", 1.0),
    ("One handed attack speed", 1.0),
    ("Two handed attack speed", 1.0),
    ("Strike damage", 1.0),
    ("Magic projectile damage", 1.0),
    ("Summon damage", 1.0),
    ("Summon attack damage multiplier", 1.0),
    ("Summoned pet attack speed", 1.0),
    ("Pet attack damage multiplier", 1.0),
    ("Damage over time", 1.0),
    ("Ranged preparation speed", 1.0),
    ("Spirit", 100.0),
    ("Healing received", 1.0),
    ("Armor", 0.0),
    ("Armor toughness", 0.0),
    ("Armor pierce", 0.0),
    ("Armor shred", 0.0),
    ("Mana cost reduction", 0.0),
];

/// Pack: share of max mana that comes back every second.
pub const MANA_PER_SECOND: f64 = 0.02;

/// Situations that mean something different for every ability.
const VAGUE: [&str; 10] = [
    "While active", "Primed hit", "Primed swing", "Special shot", "From the ability", "Right kind of target",
    "During the ability", "Last charge", "Direct attack", "Right health range",
];

#[derive(Debug, Clone, Serialize)]
pub struct Line {
    #[serde(flatten)]
    pub bonus: Bonus,
    pub from: String,
}

/// A bonus to damage, or a spell a hit can set off.
#[derive(Debug, Clone, Serialize)]
pub struct Active {
    pub from: String,
    /// `increased`, `more`, `crit chance` or `cast`.
    pub kind: String,
    #[serde(rename = "for")]
    pub target: String,
    pub v: f64,
    pub spell: String,
    pub level: u8,
    pub on: String,
    /// Seconds between two uses.
    pub cooldown: f64,
    pub when: String,
    /// The conditions one by one.
    #[serde(skip)]
    pub parts: Vec<String>,
    pub stack: String,
    pub active: bool,
    /// Part of a hit's damage that is dealt again.
    pub share: f64,
    /// Tries per second, if they do not follow from the fight itself.
    pub rate: Option<f64>,
    /// Only for the hits of the spells that the same skill sets off.
    pub own: bool,
    /// Set off by those hits, so it does not count as a new use of the skill.
    pub chained: bool,
}

/// A technique of the weapon at the player's mastery.
#[derive(Debug, Clone)]
pub struct Move {
    pub name: String,
    /// Share of a weapon hit's damage, all hits together, and how many hits that is.
    pub hit: f64,
    pub hits: f64,
    pub school: String,
    /// Raised by Strike damage.
    pub strike: bool,
    pub crit: f64,
    pub crit_damage: f64,
    pub spell: String,
    pub level: f64,
    pub time: f64,
    pub cooldown: f64,
    /// Attacks for one use.
    pub every: Option<f64>,
    pub extra: bool,
    /// Seconds between two hits while held down, and the share of max mana it takes per second.
    pub hold: f64,
    pub mana: f64,
    /// Uses per second, if the player says so.
    pub rate: Option<f64>,
    pub shots: f64,
    pub echoes: Vec<String>,
    /// Share of the time its condition holds.
    pub holds: f64,
    pub parts: Vec<String>,
}

/// A number the player can set: a counter, an average or how often something happens.
#[derive(Debug, Clone, Serialize)]
pub struct Stack {
    pub name: String,
    pub value: f64,
    /// What it would be without the player's number.
    pub average: Option<f64>,
    /// `count`, `average` or `rate`.
    pub kind: String,
}

/// Damage over time from an effect on the target.
#[derive(Debug, Clone)]
pub struct Tick {
    pub id: String,
    pub from: String,
    /// Average stacks, and stacks added per second.
    pub stacks: f64,
    pub added: f64,
}

/// One source of a timed effect, already averaged.
#[derive(Debug, Clone)]
struct Given {
    id: String,
    name: String,
    own: bool,
    from: String,
    average: f64,
    up: f64,
    added: f64,
    max: f64,
}

/// What effects are worked out from.
struct Cx<'a> {
    c: &'a Catalog,
    build: &'a Build,
    rates: &'a Rates,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Sheet {
    pub lines: Vec<Line>,
    pub effects: Vec<Active>,
    pub uncounted: Vec<String>,
    /// Chosen skills that never add damage.
    #[serde(skip)]
    pub no_damage: Vec<String>,
    /// Numbers of this build that the player can set.
    pub stacks: Vec<Stack>,
    #[serde(skip)]
    pub ticks: Vec<Tick>,
    #[serde(skip)]
    pub moves: Vec<Move>,
    /// Share of the time each condition about an effect holds.
    #[serde(skip)]
    pub up: BTreeMap<String, f64>,
    /// Average stacks of each timed effect.
    #[serde(skip)]
    pub averages: BTreeMap<String, f64>,
    /// Whether anything depends on how often the build hits.
    #[serde(skip)]
    pub waits: bool,
    #[serde(skip)]
    given: Vec<Given>,
    /// Stands in for the school of a spell that copies the last one cast.
    #[serde(skip)]
    school: String,
    /// Uses per second of the skill being read.
    #[serde(skip)]
    uses: Option<f64>,
    /// Highest values that count while exploits are off.
    #[serde(skip)]
    limits: Vec<(String, f64)>,
    /// What the exploit switch held back.
    pub held: Vec<String>,
}

impl Cx<'_> {
    /// Share of the time that all conditions hold. A switch counts as always.
    fn holds(&self, parts: &[String]) -> f64 {
        if parts.is_empty() || self.on(&parts.join(", ")) {
            return 1.0;
        }
        parts.iter().map(|p| self.part(p)).product()
    }
    fn on(&self, text: &str) -> bool {
        self.build.switches.iter().any(|s| fold(s) == fold(text))
    }
    /// `Not: target has X` holds until `Target has X` is switched on.
    fn part(&self, text: &str) -> f64 {
        if self.on(text) {
            1.0
        } else if let Some(rest) = text.strip_prefix("Not: ") {
            1.0 - self.part(rest)
        } else if text.contains(" or ") {
            1.0 - text.split(" or ").map(|t| 1.0 - self.part(t)).product::<f64>()
        } else if ["Final swing", "First swing", "Second swing"].contains(&text) {
            COMBO
        } else {
            self.rates.up.get(&fold(text)).copied().unwrap_or(0.0)
        }
    }
}

/// Pack: a timing bar fills 2.2% per tick, and 0.8% more after every hit. Taken to be hit halfway on average.
fn chain_seconds(hits: f64) -> f64 {
    let ticks = |n: f64| 0.5 / (0.022 + 0.008 * n);
    let whole = hits.min(200.0).floor();
    ((0..whole as u32).map(|n| ticks(n.into())).sum::<f64>() + (hits.min(200.0) - whole) * ticks(whole)) / 20.0
}

/// Weapon combos are taken to be three swings long.
const COMBO: f64 = 1.0 / 3.0;

/// Conditions about a group of effects.
const GROUPS: [(&str, &[&str]); 6] = [
    ("Target has Ailment", &["Bleeding", "Venom", "Poison"]),
    ("Target is cursed", &["Wither", "Weakness", "Arcane Vulnerability", "Lesser Weakness", "Soulburn"]),
    ("Target has Mutilate", &["Bleeding", "Weakness", "Lesser Weakness", "Erode"]),
    ("Target is frozen or shocked", &["Frozen", "Shocked"]),
    ("Target has Shatterflask debuffs", &["Slowness", "Venom", "Weakness", "Abyssal Curse", "Bleeding", "Gravity Well", "Arcane Vulnerability"]),
    ("Target has a harmful effect", &[]),
];
/// Things a companion does, which the player's own hits say nothing about.
const COMPANION: [&str; 3] = ["Attack by a companion", "Companion killed", "You are owned companion"];

/// What stands behind an event besides the player's ordinary hits.
struct Cause {
    /// The skill's own hits or use.
    own: bool,
    /// An enemy's hit.
    hurt: bool,
    /// The one hit that a use of the skill prepares.
    primed: bool,
}

/// Takes a condition out of the list and says whether it was there.
fn take(parts: &mut Vec<String>, name: &str) -> bool {
    let before = parts.len();
    parts.retain(|p| p != name);
    parts.len() < before
}

/// "While active" alone says nothing, so it gets the name of its ability.
pub fn name_situation(from: &str, when: &str) -> String {
    if !VAGUE.iter().any(|w| fold(when).contains(&fold(w))) {
        return when.into();
    }
    match when.strip_prefix("Not: ") {
        Some(rest) => format!("Not: {from}: {rest}"),
        None if when == "From the ability" => format!("{from}: on its own hits"),
        None => format!("{from}: {when}"),
    }
}

fn base(attr: &str) -> f64 {
    let known = BASES.iter().find(|(a, _)| *a == attr).map(|(_, v)| *v);
    known.unwrap_or(if attr.ends_with(" spell power") { 1.0 } else { 0.0 })
}

/// The gear kinds that affixes and gems name.
pub fn gear_kinds(c: &Catalog, place: &str, gear: &Gear) -> Vec<&'static str> {
    if let Some(p) = &gear.parts {
        let has = |s: &str| p.all().iter().any(|p| p.id.contains(s));
        return if has("firearm") {
            vec!["firearm"]
        } else if has("crossbow") {
            vec!["crossbow"]
        } else if has("bow_") {
            vec!["bow"]
        } else if has("shuriken") {
            vec!["throwable"]
        } else if has("trident") {
            vec!["trident"]
        } else if ["axe", "hammer", "greatsword", "zweihaender", "maul"].iter().any(|s| has(s)) {
            vec!["heavy_weapon"]
        } else if has("staff_butt") || has("runic_conductor") {
            vec!["sword", "caster"]
        } else {
            vec!["sword"]
        };
    }
    match place {
        "Helmet" => vec!["helmet"],
        "Chestplate" => vec!["chestplate"],
        "Leggings" => vec!["leggings"],
        "Boots" => vec!["boots"],
        "Weapon" | "Offhand" => match c.item(&gear.item).map(|i| i.kind.as_str()) {
            Some("Bow") => vec!["bow"],
            Some("Crossbow") => vec!["crossbow"],
            Some("Axe" | "Hammer") => vec!["heavy_weapon"],
            Some("Shield") => vec!["shield"],
            Some("Staff" | "Tome") => vec!["sword", "caster"],
            Some("Pickaxe") => vec!["pickaxe"],
            Some("Shovel") => vec!["shovel"],
            _ => vec!["sword"],
        },
        "Spellbook" => vec!["curio", "caster"],
        "Ring" => vec!["curio", "ring"],
        "Necklace" => vec!["curio", "necklace"],
        _ => vec!["curio"],
    }
}

/// Fills in a part's material and the total blade size of its weapon.
fn part_value(c: &Catalog, part: &Part, whole: &Part, text: &str) -> Option<f64> {
    let m = c.material(&part.material);
    let size: f64 = whole.all().iter().filter_map(|p| c.parts.get(&p.id)).map(|k| k.size).sum();
    eval(text, &|name| match name {
        "material.hardness" => m.map_or(0.0, |m| m.hardness),
        "material.density" => m.map_or(0.0, |m| m.density),
        "material.flexibility" => m.map_or(0.0, |m| m.flexibility),
        "collect.add.module.blade_size" => size.max(1.0),
        // The guide data has no tool level or speed per material; these are diamond's.
        "material.mining_level" => 3.0,
        "material.mining_speed" => 8.0,
        _ => 0.0,
    })
    .filter(|v| v.is_finite())
}

/// Reads one number of a firearm or repeater part, such as `damage` of `action`.
pub fn fire_value(c: &Catalog, whole: &Part, group: &str, key: &str) -> Option<f64> {
    whole.all().into_iter().find_map(|p| match c.parts.get(&p.id)?.fire.get(group)?.get(key)? {
        serde_json::Value::String(s) => part_value(c, p, whole, s),
        v => v.as_f64(),
    })
}

/// A readable name for a weapon built from parts: the material and name of its main part.
pub fn weapon_name(c: &Catalog, weapon: &Part) -> String {
    let all = weapon.all();
    let main = all
        .iter()
        .find(|p| ["blade_", "axe_", "handheld_", "bow_arms", "firearm_body", "crossbow_stock", "quarterstaff", "shuriken", "cutlass", "hammer"]
            .iter()
            .any(|s| p.id.starts_with(s) && p.id != "handheld_handle" && p.id != "cutlass_guard"))
        .unwrap_or(&all[0]);
    let kind = c.parts.get(&main.id).map_or(main.id.as_str(), |k| k.name.as_str());
    // "Katana Blade" is a katana, but a Chain Blade and a Runic Blade are called that.
    let keep = ["blade_chain_blade", "blade_runic"].contains(&main.id.as_str());
    let words = kind.split_whitespace().filter(|w| keep || !["blade", "blades", "head", "arms", "body", "stock"].contains(&w.to_lowercase().as_str()));
    let mut kind = crate::text::title_case(&words.collect::<Vec<_>>().join("_"));
    if main.id == "blade_runic" && !kind.ends_with("Blade") {
        kind.push_str(" Blade");
    }
    match c.material(&main.material) {
        Some(m) => format!("{} {}", m.name.trim(), kind),
        None => kind,
    }
}

/// Whether either hand holds the weapon this class is made for.
pub fn holds_class_weapon(c: &Catalog, build: &Build, class: &Class) -> bool {
    let wanted = c.class_parts.get(&class.id);
    let hands = [&build.weapon.parts, &build.offhand.parts];
    let mut ids = hands.into_iter().flatten().flat_map(|p| p.all()).map(|p| &p.id);
    match class.id.as_str() {
        "gunslinger" => ids.any(|i| i == "firearm_body_six_shooter" || i == "firearm_body_clockwork"),
        _ => ids.any(|i| wanted.is_some_and(|w| w.contains(i))),
    }
}

pub fn gear_name(c: &Catalog, gear: &Gear) -> String {
    match (&gear.parts, c.item(&gear.item)) {
        (Some(p), _) => weapon_name(c, p),
        (None, Some(i)) => i.name.clone(),
        _ => gear.item.clone(),
    }
}

impl Sheet {
    pub fn of(c: &Catalog, build: &Build) -> Sheet {
        Sheet::with(c, build, &Rates::default())
    }

    /// The sheet of a build that hits and casts this often.
    pub fn with(c: &Catalog, build: &Build, rates: &Rates) -> Sheet {
        let cx = &Cx { c, build, rates };
        let mut s = Sheet::default();
        let school = build.spells.iter().find_map(|p| c.spell(&p.id)).map(|s| s.school.to_lowercase());
        s.school = school.filter(|s| !s.is_empty()).unwrap_or("fire".into());
        if !build.exploits {
            s.limits = c.limits.stats.iter().map(|(a, v)| (a.clone(), *v)).collect();
        }
        for (place, gear) in build.gear() {
            s.add_gear(c, build, &place, gear);
        }
        s.add_techniques(cx);
        for pick in &build.classes {
            s.add_class(cx, pick);
        }
        for p in &build.passives {
            let Some(n) = c.node(&p.code) else { continue };
            if let Some(o) = n.choices.get(p.choice).or(n.choices.first()) {
                s.line(Bonus::new(&o.attr, o.op, o.v), &n.name);
            }
            n.stats.iter().for_each(|b| s.line(b.clone(), &n.name));
            n.effects.iter().for_each(|e| s.effect(cx, e, 5, &n.name));
            if n.choices.is_empty() && n.stats.is_empty() && n.effects.is_empty() {
                s.uncounted.push(format!("{} (passive)", n.name));
            }
        }
        for (id, count) in &build.small {
            if let Some(n) = c.small.iter().find(|n| &n.id == id) {
                let v = n.v * f64::from((*count).min(n.max));
                s.line(Bonus::new(&n.attr, n.op, v), "Small passive nodes");
            }
        }
        for id in &build.elixirs {
            if let Some(e) = c.elixirs.iter().find(|e| &e.id == id) {
                s.add_elixir(cx, e);
            }
        }
        build.extra.iter().for_each(|b| s.line(b.clone(), "Extra stats"));
        s.add_buffs(cx);
        s.add_core(c);
        let over = s.limits.iter().filter(|(a, max)| s.raw(a, base(a)) > *max + 1e-9);
        let over: Vec<String> = over.map(|(a, _)| a.clone()).collect();
        s.held.extend(over);
        s.held.sort();
        s.held.dedup();
        s.uncounted.sort();
        s.uncounted.dedup();
        s
    }

    /// An elixir as often as its cooldown allows. Affix rolls also stand for its rarity.
    fn add_elixir(&mut self, cx: &Cx, e: &Elixir) {
        // Pack: six rarities, and each takes a tenth off the cooldown.
        let (g, rarity) = (&e.gives, cx.build.roll.between([1.0, 6.0]));
        if !g.why.is_empty() {
            self.uncounted.push(format!("{}: {}", e.name, g.why));
            return;
        }
        if let Some(mana) = g.mana {
            let per_second = cx.build.roll.between(mana) / g.cooldown;
            self.line(Bonus::new("Mana regen", Op::Add, per_second / MANA_PER_SECOND), &e.name);
            return;
        }
        let mut stats: Vec<Bonus> = g.stats.iter().map(|s| Bonus::new(&s.attr, s.op, cx.build.roll.between(s.v))).collect();
        for (id, level) in &g.effects {
            let level = cx.build.roll.between(*level);
            let of = cx.c.buffs.get(id).into_iter().flat_map(|b| &b.stats);
            stats.extend(of.map(|s| Bonus::new(&s.attr, s.op, s.v * level)));
        }
        let Some(seconds) = g.seconds.filter(|_| !stats.is_empty()) else {
            self.no_damage.push(e.name.clone());
            return;
        };
        let share = (cx.build.roll.between(seconds) / (g.cooldown * (11.0 - rarity) / 10.0)).min(1.0);
        let share = self.stack(cx.build, &format!("Average {}", e.name), "average", Some(share)).min(1.0);
        for b in stats {
            self.line(Bonus::new(&b.attr, b.op, b.v * share), &e.name);
        }
    }

    fn line(&mut self, bonus: Bonus, from: &str) {
        if bonus.v != 0.0 {
            self.lines.push(Line { bonus, from: from.into() });
        }
    }

    fn add_gear(&mut self, c: &Catalog, build: &Build, place: &str, gear: &Gear) {
        if gear.is_empty() {
            return;
        }
        let name = gear_name(c, gear);
        if let Some(whole) = &gear.parts {
            for p in whole.all() {
                let Some(kind) = c.parts.get(&p.id) else { continue };
                // The offhand weapon has its own damage and speed; the rest helps both hands.
                for (attr, op, text) in &kind.attrs {
                    if place == "Offhand" && WEAPON_ONLY.contains(&attr.as_str()) {
                        continue;
                    }
                    if let Some(v) = part_value(c, p, whole, text) {
                        self.line(Bonus::new(attr, *op, v), &format!("{name}: {}", kind.name));
                    }
                }
            }
        } else if let Some(i) = c.item(&gear.item).filter(|i| i.category != "Armor" || ARMOR.contains(&place)) {
            // An armor piece worn as a curio, such as wings on the back, gives none of its numbers.
            if place == "Weapon" {
                self.line(Bonus::new("Attack damage", Op::Add, i.damage.map_or(0.0, |d| d - 1.0)), &name);
                self.line(Bonus::new("Attack speed", Op::Add, i.speed.map_or(0.0, |s| s - 4.0)), &name);
            }
            self.line(Bonus::new("Armor", Op::Add, i.armor), &name);
            self.line(Bonus::new("Armor toughness", Op::Add, i.toughness), &name);
            self.line(Bonus::new("Knockback resistance", Op::Add, i.knockback / 100.0), &name);
            i.stats.iter().for_each(|b| self.line(b.clone(), &name));
            if !i.has_numbers() {
                self.uncounted.push(format!("{name} (no numbers in the files)"));
            }
        }
        for a in &gear.affixes {
            if let Some(k) = c.affixes.iter().find(|k| k.id == a.id) {
                if let Some(v) = k.values.get(&a.rarity) {
                    self.line(Bonus::new(&k.attr, k.op, v.at(build.roll)), &format!("{name}: {}", k.name));
                }
            }
        }
        let kinds = gear_kinds(c, place, gear);
        for (n, g) in gear.gems.iter().enumerate() {
            let Some(k) = c.gems.iter().find(|k| k.id == g.id) else { continue };
            // Stacking one gem in every socket works, but only counts with the exploit switch on.
            if !build.exploits && gear.gems[..n].iter().any(|o| o.id == g.id) {
                self.held.push(format!("a second {}", k.name));
                continue;
            }
            let row = k.bonuses.iter().find(|r| r.fits.is_empty() || r.fits.iter().any(|f| kinds.contains(&f.as_str())));
            let mut counted = false;
            for a in row.iter().flat_map(|r| &r.attrs) {
                if let Some(v) = a.values.get(&g.rarity) {
                    self.line(Bonus::new(&a.attr, a.op, v.at(build.roll)), &format!("{name}: {}", k.name));
                    counted = true;
                }
            }
            if !counted {
                self.uncounted.push(format!("{} in {name}", k.name));
            }
        }
        for e in &gear.enchants {
            let Some(k) = c.enchants.iter().find(|k| k.id == e.id) else { continue };
            if !c.enchant_effects.contains_key(&e.id) {
                self.uncounted.push(format!("{} (enchantment)", k.name));
            }
        }
    }

    fn add_class(&mut self, cx: &Cx, pick: &ClassPick) {
        let (c, build) = (cx.c, cx.build);
        let Some(class) = c.class(&pick.id) else { return };
        for (name, rank) in &pick.skills {
            let Some(skill) = class.skills.iter().find(|s| &s.name == name) else { continue };
            let rank = (*rank).min(5);
            if rank == 0 {
                continue;
            }
            self.uses = skill.effects.iter().find(|e| e.kind == "use").and_then(|e| e.every(rank)).map(|s| 1.0 / s);
            for e in &skill.effects {
                let Some(e) = unlocked(e, skill, pick, rank) else { continue };
                // Button combos belong to the class weapon.
                if (e.weapon || e.on == "input") && !holds_class_weapon(c, build, class) {
                    self.uncounted.push(format!("{name}: needs {}", class.weapon));
                    continue;
                }
                self.effect(cx, &e, rank, name);
            }
            if skill.harmless {
                self.no_damage.push(name.clone());
            } else if skill.effects.is_empty() {
                self.uncounted.push(format!("{name} (skill)"));
            }
        }
        for (tier, option) in class.mastery.iter().zip(&pick.mastery) {
            if let Some(m) = usize::from(*option).checked_sub(1).and_then(|n| tier.get(n)) {
                self.uses = m.effects.iter().find(|e| e.kind == "use").and_then(|e| e.every(5)).map(|s| 1.0 / s);
                m.effects.iter().for_each(|e| self.effect(cx, e, 5, &m.name));
                if m.effects.is_empty() {
                    self.uncounted.push(format!("{} (mastery)", m.name));
                }
            }
        }
    }

    /// What the weapon does on its own button.
    fn add_techniques(&mut self, cx: &Cx) {
        /// The game ends weapon mastery at this level.
        const CAP: f64 = 10.0;
        let Some(whole) = &cx.build.weapon.parts else { return };
        for part in whole.all() {
            let Some(all) = cx.c.techniques.get(&part.id) else { continue };
            for t in all {
                if t.plain {
                    self.no_damage.push(t.name.clone());
                    continue;
                }
                if !t.skip.is_empty() {
                    self.uncounted.push(format!("{}: {}", t.name, t.skip));
                    continue;
                }
                let grows = [t.hit.unwrap_or_default(), t.crit, t.crit_damage, t.level, t.cooldown, t.mana, t.every.unwrap_or_default()].iter().any(|v| v[1] != 0.0);
                let level = if grows || t.levels.is_some() { self.stack(cx.build, "Weapon mastery level", "count", Some(CAP)).min(CAP) } else { CAP };
                if t.levels.is_some_and(|[from, to]| level < from || level.floor() > to) {
                    continue;
                }
                let at = |v: [f64; 2]| v[0] + v[1] * level / CAP;
                let mut hit = t.hit.map_or(1.0, at) * t.times.unwrap_or(1.0);
                let mut hits = t.times.unwrap_or(1.0);
                let strike = !t.strikes.is_empty();
                let strikes: Vec<&StrikeShare> = t.strikes.iter().filter_map(|s| cx.c.strikes.get(s)).map(|s| &s.formula).collect();
                if !strikes.is_empty() {
                    hit *= strikes.iter().map(|s| s.weapon * s.times).sum::<f64>() / strikes.len() as f64;
                    hits *= strikes.iter().map(|s| s.times).sum::<f64>() / strikes.len() as f64;
                }
                if let Some(p) = &t.per {
                    let count = match cx.rates.stacks.get(&p.stack) {
                        Some(average) => *average,
                        None => self.stack(cx.build, &p.stack, "count", None),
                    };
                    self.waits = true;
                    hit *= 1.0 + at(p.each) * count.min(p.max);
                }
                let mut time = t.time;
                if t.chain {
                    let timed = self.stack(cx.build, "Timed hits per chain", "count", Some(5.0));
                    (hit, hits, time) = (hit * timed, hits * timed, chain_seconds(timed));
                }
                let material = if t.material.is_empty() { 0.0 } else { part_value(cx.c, part, whole, &t.material).unwrap_or(0.0) };
                let parts: Vec<String> = t.when.split(", ").filter(|p| !p.is_empty()).map(str::to_string).collect();
                let rate = if t.rate.is_empty() { None } else { Some(self.stack(cx.build, &t.rate, "rate", None) / 60.0) };
                self.moves.push(Move {
                    name: t.name.clone(),
                    hit,
                    hits,
                    school: t.school.clone(),
                    strike,
                    crit: at(t.crit),
                    crit_damage: at(t.crit_damage),
                    spell: t.spell.clone(),
                    level: at(t.level).floor(),
                    time,
                    cooldown: (at(t.cooldown) + material).max(t.least),
                    every: t.every.map(|e| at(e).ceil().max(1.0)),
                    extra: t.extra,
                    hold: t.hold,
                    mana: at(t.mana),
                    rate,
                    shots: t.shots,
                    echoes: t.echoes.clone(),
                    holds: cx.holds(&parts),
                    parts,
                });
            }
        }
    }

    /// A number the player can set. Returns the one that counts.
    fn stack(&mut self, build: &Build, name: &str, kind: &str, average: Option<f64>) -> f64 {
        let set = build.stacks.get(name).map(|v| v.max(0.0));
        let value = set.or(average).unwrap_or(0.0);
        if !self.stacks.iter().any(|s| s.name == name) {
            self.stacks.push(Stack { name: name.into(), value, average, kind: kind.into() });
        }
        value
    }
    /// The highest number of stacks that counts.
    fn most(&mut self, build: &Build, name: &str, count: f64) -> f64 {
        let max = if build.exploits { f64::MAX } else { Catalog::get().limits.stacks };
        if count > max {
            self.held.push(format!("{name} above {max}"));
        }
        count.min(max)
    }

    fn effect(&mut self, cx: &Cx, e: &Effect, rank: u8, from: &str) {
        let at = |v: &[f64]| v.get(usize::from(rank) - 1).or(v.last()).copied().unwrap_or(0.0);
        let (mut v, mut share) = (at(&e.v), if e.share.is_empty() { 1.0 } else { at(&e.share) });
        if v == 0.0 || e.kind == "use" {
            return;
        }
        if !e.stack.is_empty() {
            // A counter that is a timed effect has an average, unless the player set the counter.
            let average = cx.rates.stacks.get(&e.stack).filter(|_| !cx.build.stacks.contains_key(&e.stack));
            let count = match average {
                Some(a) => self.stack(cx.build, &format!("Average {}", e.stack), "average", Some(*a)),
                None => self.stack(cx.build, &e.stack, "count", None),
            };
            let count = self.most(cx.build, &e.stack, count);
            // More stacks make an echo stronger. They do not make it come more often.
            if e.kind == "echo" { (v, share) = (v * count.min(1.0), share * count) } else { v *= count }
        }
        let mut parts: Vec<String> = e.when.split(", ").filter(|p| !p.is_empty()).map(str::to_string).collect();
        let own = e.kind != "attr" && take(&mut parts, "From the ability");
        let event = ["buff", "cast", "strike", "echo"].contains(&e.kind.as_str());
        let hurt = event && take(&mut parts, "Hit by an enemy");
        // One hit for every use of the skill.
        let primed = event && (take(&mut parts, "Primed hit") | take(&mut parts, "Primed swing"));
        let companion = event && COMPANION.iter().any(|w| parts.iter().any(|p| p == w));
        parts.iter_mut().for_each(|p| *p = name_situation(from, p));
        let (when, holds) = (parts.join(", "), cx.holds(&parts));
        if e.kind == "attr" {
            self.line(Bonus::new(&e.attr, e.op, v * holds), from);
            return;
        }
        let spell = e.spell.replace("{school}", &self.school);
        let cooldown = e.every(rank).unwrap_or(0.0);
        let mut a = Active {
            from: from.into(),
            kind: e.kind.clone(),
            target: e.target.clone(),
            v: if holds > 0.0 { v * holds } else { v },
            spell,
            level: at(&e.level) as u8,
            on: e.on.clone(),
            cooldown,
            when,
            parts,
            stack: e.stack.clone(),
            active: holds > 0.0 && v != 0.0,
            share,
            rate: None,
            own,
            chained: false,
        };
        if !event {
            self.effects.push(a);
            return;
        }
        // A sure trigger without a cooldown or condition has a limit the files do not show.
        let unlimited = e.kind == "cast" && v >= 1.0 && cooldown == 0.0 && e.when.is_empty() && !e.linked;
        // Buttons without the class weapon do nothing. A technique's echo needs the technique.
        let repeats = self.moves.iter().find(|m| m.echoes.iter().any(|n| n == from)).map(|m| (m.name.clone(), m.shots > 0.0));
        let missing = e.linked && ((e.kind == "cast" && e.on == "input") || (e.kind == "echo" && repeats.is_none()));
        if companion || missing || (unlimited && Rates::default().of(&e.on).is_some()) {
            let what = match e.kind.as_str() {
                "cast" => spell_name(&a.spell),
                "buff" => e.name.clone(),
                _ => "damage".into(),
            };
            self.uncounted.push(format!("{from}: extra {what}"));
            return;
        }
        if let Some((name, thrown)) = repeats.filter(|_| e.kind == "echo") {
            a.on = if thrown { "attack".into() } else { format!("technique:{name}") };
            self.effects.push(a);
            return;
        }
        (a.rate, a.chained) = self.rate(cx, e, cooldown, from, Cause { own: own || e.linked, hurt, primed });
        if e.kind == "buff" {
            self.give(cx, e, &a, at(&e.stacks), at(&e.max), at(&e.seconds));
        } else {
            self.effects.push(a);
        }
    }

    /// Tries per second, or nothing when the fight itself decides. Also says if they come from the skill's own hits.
    fn rate(&mut self, cx: &Cx, e: &Effect, cooldown: f64, from: &str, cause: Cause) -> (Option<f64>, bool) {
        const AT_WILL: f64 = 1e9;
        let per_minute = |s: &mut Sheet, name: &str| (Some(s.stack(cx.build, name, "rate", None) / 60.0), false);
        match e.on.as_str() {
            _ if cause.hurt => per_minute(self, "Enemy hits per minute"),
            _ if cause.primed => match self.uses {
                Some(uses) => (Some(uses), false),
                None => per_minute(self, &format!("{from}: uses per minute")),
            },
            "death" | "corpse_contact" => per_minute(self, "Kills per minute"),
            "kick_hit" => per_minute(self, "Kicks per minute"),
            on if on.starts_with("block") => per_minute(self, "Blocks per minute"),
            "state" => (None, false),
            "input" if e.kind == "cast" => (None, false),
            on if !e.by.is_empty() && e.by.iter().all(|s| s.starts_with("school:") || cx.c.spell(s).is_some()) => {
                self.waits = true;
                (Some(cx.rates.of_spells(on, &e.by)), true)
            }
            on if !cause.own && Rates::default().of(on).is_some() => (None, false),
            // Used by hand as soon as it is ready.
            _ if !cause.own && cooldown > 0.0 => (Some(AT_WILL), false),
            on => {
                self.waits = true;
                let hit = on.contains("hit") || ["contact", "pulse", "spell_spawn", "projectile_spawn", "spawn"].contains(&on);
                match (cx.rates.skills.get(from), self.uses) {
                    (Some((casts, hits)), _) if hit => (Some(if on.contains("hit") { *hits } else { *casts }), true),
                    (_, Some(uses)) => (Some(uses), hit),
                    _ => (per_minute(self, &format!("{from}: uses per minute")).0, hit),
                }
            }
        }
    }

    /// Notes a timed effect with its average.
    fn give(&mut self, cx: &Cx, e: &Effect, a: &Active, stacks: f64, max: f64, seconds: f64) {
        let id = e.effect.replace("{school}", &self.school);
        let known = cx.c.buffs.get(&id);
        let name = known.map_or(e.name.clone(), |b| b.name.clone());
        // Effects thrown on an area or left by kills reach the player too, others go to allies.
        let own = e.own || (known.is_some_and(|b| b.is_own()) && ["death", "area_hit"].contains(&e.on.as_str()));
        self.waits = true;
        let g = Grant {
            mode: e.mode,
            chance: if a.active { a.v } else { 0.0 },
            rate: a.rate.or(cx.rates.of(&e.on)).unwrap_or(0.0),
            seconds,
            cooldown: a.cooldown,
            stacks,
            max,
        };
        let (average, up, added) = match e.on.as_str() {
            "state" => (g.chance * stacks, g.chance, 0.0),
            _ => (g.average(), g.uptime(), g.per_second() * stacks),
        };
        // Only for the list of situations.
        self.effects.push(Active { v: 0.0, active: false, ..a.clone() });
        self.given.push(Given { id, name, own, from: a.from.clone(), average, up, added, max: max.max(stacks) });
    }

    /// Adds up the sources of every timed effect and applies their average.
    fn add_buffs(&mut self, cx: &Cx) {
        let given = std::mem::take(&mut self.given);
        let mut all: BTreeMap<(String, bool), Vec<Given>> = BTreeMap::new();
        for g in given {
            all.entry((g.id.clone(), g.own)).or_default().push(g);
        }
        let mut names: Vec<(String, f64)> = Vec::new();
        for ((id, own), sources) in all {
            let name = &sources[0].name;
            let up = 1.0 - sources.iter().map(|g| 1.0 - g.up).product::<f64>();
            self.up.insert(fold(&format!("{} {name}", if own { "You have" } else { "Target has" })), up);
            if !own {
                names.push((name.clone(), up));
            }
            let Some(b) = cx.c.buffs.get(&id).filter(|b| b.is_own() == own) else { continue };
            let max = sources.iter().map(|g| g.max).fold(0.0, f64::max);
            let average = sources.iter().map(|g| g.average).sum::<f64>().min(max);
            self.averages.insert(name.clone(), average);
            let stacks = if b.matters() { self.stack(cx.build, &format!("Average {name}"), "average", Some(average)) } else { average };
            let stacks = self.most(cx.build, name, stacks);
            if stacks <= 0.0 {
                continue;
            }
            let mut from: Vec<&str> = sources.iter().map(|g| g.from.as_str()).collect();
            from.dedup();
            let from = format!("{name} from {}", from.join(", "));
            for s in &b.stats {
                self.line(Bonus::new(&s.attr, s.op, s.v * stacks), &from);
            }
            let a = Active {
                from: name.clone(),
                kind: "more".into(),
                target: b.kind.clone(),
                v: b.taken * stacks,
                spell: String::new(),
                level: 0,
                on: String::new(),
                cooldown: 0.0,
                when: String::new(),
                parts: Vec::new(),
                stack: String::new(),
                active: true,
                share: 1.0,
                rate: None,
                own: false,
                chained: true,
            };
            if b.taken > 0.0 {
                self.effects.push(a.clone());
            }
            if !b.cast.is_empty() {
                let (v, level) = if b.chance > 0.0 { (b.chance * stacks, 1.0) } else {
                    let level = (average / up.max(1e-9)).round().max(1.0);
                    ((stacks / level).min(1.0), level)
                };
                self.effects.push(Active { kind: "cast".into(), v, spell: b.cast.clone(), level: level as u8, on: b.on.clone(), ..a });
            }
            if b.dot + b.burn + b.burst > 0.0 {
                self.ticks.push(Tick { id, from, stacks, added: sources.iter().map(|g| g.added).sum() });
            }
        }
        for (group, members) in GROUPS {
            let any = names.iter().filter(|(n, _)| members.is_empty() || members.contains(&n.as_str())).map(|(_, up)| 1.0 - up).product::<f64>();
            self.up.insert(fold(group), 1.0 - any);
        }
    }

    /// Strength, Dexterity, Intelligence and Instinct raise other stats, a step at a time.
    fn add_core(&mut self, c: &Catalog) {
        for (core, attr, every, amount, op) in &c.core {
            let steps = (self.value(core) / every).floor();
            self.line(Bonus::new(attr, *op, steps * amount), core);
        }
    }

    pub fn value(&self, attr: &str) -> f64 {
        self.value_from(attr, base(attr))
    }

    /// The same sum with another starting value, for a second weapon.
    pub fn value_from(&self, attr: &str, start: f64) -> f64 {
        let v = self.raw(attr, start);
        self.limits.iter().find(|(a, _)| a == attr).map_or(v, |(_, max)| v.min(*max))
    }

    fn raw(&self, attr: &str, start: f64) -> f64 {
        let of = |op: Op| self.lines.iter().filter(move |l| l.bonus.attr == attr && l.bonus.op == op).map(|l| l.bonus.v);
        let total: f64 = of(Op::Total).map(|v| 1.0 + v).product();
        ((start + of(Op::Add).sum::<f64>()) * (1.0 + of(Op::Base).sum::<f64>()) * total).max(0.0).min(HIGHEST)
    }
}

/// Parts of these only work for the hand that holds them.
const WEAPON_ONLY: [&str; 8] = [
    "Attack damage", "Attack speed", "Projectile damage", "Projectile speed", "Bow draw time", "Draw speed", "Critical chance", "Critical damage",
];

/// The effect if its perk or choice is taken, without the choice in its condition.
fn unlocked(e: &Effect, skill: &Skill, pick: &ClassPick, rank: u8) -> Option<Effect> {
    let picked = |name: &str| pick.picks.iter().any(|p| fold(p) == fold(&format!("{}|{name}", skill.name)));
    if !e.perk.is_empty() {
        let perk = skill.perks.iter().find(|p| p.name == e.perk && p.rank <= rank)?;
        if perk.choice && !picked(&perk.name) {
            return None;
        }
    }
    let mut e = e.clone();
    let mut rest = Vec::new();
    for part in e.when.split(", ") {
        if !part.contains("Choice: ") {
            rest.push(part);
        } else if !part.split(" or ").any(|p| p.strip_prefix("Choice: ").is_some_and(picked)) {
            return None;
        }
    }
    e.when = rest.join(", ");
    Some(e)
}

pub fn spell_name(id: &str) -> String {
    match Catalog::get().spell(id) {
        Some(s) => s.name.clone(),
        None => crate::text::title_case(id.rsplit(':').next().unwrap_or(id)),
    }
}

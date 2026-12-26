//! A character build, as the window sends it and as it is saved.
use super::catalog::Catalog;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum Op {
    /// Added to the base value.
    #[default]
    #[serde(rename = "+")]
    Add,
    /// A share of the base value; several of these add up.
    #[serde(rename = "%")]
    Base,
    /// Multiplies the total; several of these multiply each other.
    #[serde(rename = "x")]
    Total,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
pub struct Bonus {
    pub attr: String,
    pub op: Op,
    pub v: f64,
}

impl Bonus {
    pub fn new(attr: &str, op: Op, v: f64) -> Self {
        Bonus { attr: attr.into(), op, v }
    }
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct ClassPick {
    pub id: String,
    /// Skill name to rank.
    pub skills: BTreeMap<String, u8>,
    /// Chosen perks as `Skill|Perk`.
    pub picks: BTreeSet<String>,
    /// One entry per mastery tier: 0 for none, otherwise 1 or 2.
    pub mastery: Vec<u8>,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Part {
    pub id: String,
    pub material: String,
    pub slots: BTreeMap<String, Part>,
}

impl Part {
    /// This part and everything attached to it.
    pub fn all(&self) -> Vec<&Part> {
        let mut out = vec![self];
        self.slots.values().for_each(|p| out.extend(p.all()));
        out
    }
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Upgrade {
    pub id: String,
    pub rarity: String,
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Enchant {
    pub id: String,
    pub level: u8,
}

/// One equipped thing: a named item or a weapon assembled from parts.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Gear {
    pub item: String,
    pub parts: Option<Part>,
    pub affixes: Vec<Upgrade>,
    pub gems: Vec<Upgrade>,
    pub enchants: Vec<Enchant>,
}

impl Gear {
    pub fn is_empty(&self) -> bool {
        self.item.is_empty() && self.parts.is_none()
    }
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Curio {
    pub slot: String,
    pub gear: Gear,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct SpellPick {
    pub id: String,
    pub level: u8,
    /// How many times one cast hits the target.
    pub hits: f64,
}

impl Default for SpellPick {
    fn default() -> Self {
        SpellPick { id: String::new(), level: 1, hits: 1.0 }
    }
}

#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Passive {
    pub code: String,
    /// Chosen option for nodes that offer several; 0 is the first.
    pub choice: usize,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Target {
    pub name: String,
    pub health: f64,
    pub armor: f64,
    pub count: u32,
}

impl Default for Target {
    fn default() -> Self {
        Target { name: "Training dummy".into(), health: 0.0, armor: 0.0, count: 1 }
    }
}

impl Target {
    pub fn presets() -> Vec<Target> {
        let t = |name: &str, health, armor, count| Target { name: name.into(), health, armor, count };
        vec![Target::default(), t("Armored mob", 100.0, 20.0, 1), t("Boss", 1000.0, 30.0, 1), t("Group of 5", 40.0, 5.0, 5)]
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Roll {
    Low,
    #[default]
    Middle,
    High,
}

impl Roll {
    /// Between the lowest and the highest value.
    pub fn between(self, [lo, hi]: [f64; 2]) -> f64 {
        match self {
            Roll::Low => lo,
            Roll::Middle => (lo + hi) / 2.0,
            Roll::High => hi,
        }
    }
}

/// No stat or factor counts for more. Far above anything in the game, and low enough that their product is still a number.
pub const HIGHEST: f64 = 1e12;

/// Pets are kept with the other numbers of a build, so older versions can still read it.
pub const PET: &str = "Pet: ";

pub const ARMOR: [&str; 4] = ["Helmet", "Chestplate", "Leggings", "Boots"];

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Build {
    pub id: String,
    pub name: String,
    pub notes: String,
    pub classes: Vec<ClassPick>,
    pub weapon: Gear,
    pub offhand: Gear,
    pub armor: [Gear; 4],
    pub curios: Vec<Curio>,
    pub spells: Vec<SpellPick>,
    pub passives: Vec<Passive>,
    /// Small passive nodes: bonus id to how many are taken.
    pub small: BTreeMap<String, u32>,
    pub elixirs: Vec<String>,
    /// Bonuses typed in by hand.
    pub extra: Vec<Bonus>,
    /// Situations switched on, by their text.
    pub switches: BTreeSet<String>,
    /// Stack counters, such as Bloodlust.
    pub stacks: BTreeMap<String, f64>,
    pub target: Target,
    pub roll: Roll,
    pub exploits: bool,
}

impl Default for Build {
    fn default() -> Self {
        Build::new()
    }
}

impl Build {
    /// An empty character with the pack's default curio slots.
    pub fn new() -> Self {
        let slots = &Catalog::get().default_slots;
        let curios = slots.iter().flat_map(|(slot, n)| {
            (0..*n).map(|_| Curio { slot: slot.clone(), gear: Gear::default() })
        });
        Build {
            id: String::new(),
            name: "New build".into(),
            notes: String::new(),
            classes: Vec::new(),
            weapon: Gear::default(),
            offhand: Gear::default(),
            armor: Default::default(),
            curios: curios.collect(),
            spells: Vec::new(),
            passives: Vec::new(),
            small: BTreeMap::new(),
            elixirs: Vec::new(),
            extra: Vec::new(),
            switches: BTreeSet::new(),
            stacks: BTreeMap::new(),
            target: Target::default(),
            roll: Roll::default(),
            exploits: false,
        }
    }

    /// Builds come from strangers too, as codes and backup files. Cuts numbers and lists that would stop the engine
    /// or keep it busy for minutes, far above what any real build has.
    pub fn within_limits(mut self) -> Self {
        const NUMBER: f64 = 1e9;
        const UPGRADES: usize = 100;
        const PARTS: usize = 200;
        let cut = |v: &mut f64| *v = v.clamp(-NUMBER, NUMBER);
        self.classes.truncate(100);
        self.curios.truncate(300);
        self.spells.truncate(1000);
        self.passives.truncate(1000);
        self.elixirs.truncate(300);
        self.extra.truncate(300);
        self.spells.iter_mut().for_each(|s| cut(&mut s.hits));
        self.extra.iter_mut().for_each(|e| cut(&mut e.v));
        self.stacks.values_mut().for_each(cut);
        cut(&mut self.target.health);
        cut(&mut self.target.armor);
        let worn = [&mut self.weapon, &mut self.offhand].into_iter().chain(&mut self.armor).chain(self.curios.iter_mut().map(|c| &mut c.gear));
        for g in worn {
            g.affixes.truncate(UPGRADES);
            g.gems.truncate(UPGRADES);
            g.enchants.truncate(UPGRADES);
            g.parts = g.parts.take().filter(|p| p.all().len() <= PARTS);
        }
        self
    }

    /// Every equipped thing with the name of its place.
    pub fn gear(&self) -> Vec<(String, &Gear)> {
        let mut out = vec![("Weapon".to_string(), &self.weapon), ("Offhand".to_string(), &self.offhand)];
        out.extend(ARMOR.iter().zip(&self.armor).map(|(n, g)| (n.to_string(), g)));
        out.extend(self.curios.iter().map(|c| (Catalog::get().slot_name(&c.slot), &c.gear)));
        out
    }
}

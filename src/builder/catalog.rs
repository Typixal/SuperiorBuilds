//! Everything a build can be made of, read once from the embedded data.
use super::strengths::Strength;
use super::buffs::{Buff, Mode};
use super::model::*;
use crate::text::{clean, fold, title_case};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::OnceLock;

const CODEX: &str = include_str!("../../content/data/codex_classes.json");
/// The browser gets the guide without its pictures, which are files on the site. See `build.rs`.
#[cfg(target_arch = "wasm32")]
pub const GUIDE: &str = include_str!(concat!(env!("OUT_DIR"), "/all-builds.html"));
#[cfg(not(target_arch = "wasm32"))]
pub const GUIDE: &str = include_str!("../../content/pages/all-builds.html");

macro_rules! data {
    ($name:literal) => {
        serde_json::from_str(include_str!(concat!("../../content/data/builder/", $name, ".json"))).expect($name)
    };
}

#[derive(Debug, Clone, Serialize)]
pub struct Item {
    pub id: String,
    pub name: String,
    #[serde(rename = "mod")]
    pub source: String,
    pub category: String,
    pub kind: String,
    pub damage: Option<f64>,
    pub speed: Option<f64>,
    pub armor: f64,
    pub toughness: f64,
    pub knockback: f64,
    pub stats: Vec<Bonus>,
    pub text: String,
    pub sources: Vec<String>,
    pub slots: Vec<String>,
    pub icon: Option<usize>,
}

impl Item {
    /// Whether the files give any number for this item.
    pub fn has_numbers(&self) -> bool {
        self.damage.is_some() || self.armor > 0.0 || !self.stats.is_empty()
    }
}

/// A number that may grow with the spell's level: the same at every level, or `[start, step]` for `start + step * level`.
#[derive(Debug, Clone, Copy, PartialEq, Deserialize, Serialize)]
#[serde(untagged)]
pub enum Grow {
    Same(f64),
    Steps([f64; 2]),
}

impl Default for Grow {
    fn default() -> Self {
        Grow::Same(0.0)
    }
}

impl Grow {
    pub fn at(self, level: f64) -> f64 {
        match self {
            Grow::Same(v) => v,
            Grow::Steps([start, step]) => start + step * level,
        }
    }
}

/// One kind of hit of a spell. Each field is multiplied by what its name says; `add` stands alone.
#[derive(Debug, Clone, PartialEq, Deserialize, Serialize)]
#[serde(default)]
pub struct Formula {
    pub add: Grow,
    /// The spell's own power: its base power, Spell power and its school.
    pub power: Grow,
    pub level: Grow,
    pub weapon: Grow,
    /// Spell power and the school, without a base power.
    pub mult: Grow,
    /// The school's power alone.
    pub school: Grow,
    /// A share of one weapon hit, times Spell power and the school.
    pub echo: Grow,
    /// A share of the weapon's Attack damage, times Spell power and the school.
    pub blade: Grow,
    /// How many times one cast hits one target.
    pub times: Grow,
}

impl Default for Formula {
    fn default() -> Self {
        let no = Grow::default();
        Formula { add: no, power: no, level: no, weapon: no, mult: no, school: no, echo: no, blade: no, times: Grow::Same(1.0) }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Spell {
    pub id: String,
    pub name: String,
    pub school: String,
    pub max: u8,
    pub cooldown: Option<f64>,
    pub mana: Option<f64>,
    pub mana_per_level: f64,
    pub cast_ticks: f64,
    pub cast: String,
    pub text: String,
    #[serde(rename = "mod")]
    pub source: String,
    pub icon: Option<usize>,
    pub base: f64,
    pub per: f64,
    pub formula: Option<Formula>,
    /// Further hits of the same cast.
    pub more: Vec<Formula>,
    /// `none` for a spell that deals no damage itself.
    pub kind: String,
}

/// What a weapon part does on its own button. Pairs are the value without mastery and what full mastery adds.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Technique {
    pub name: String,
    /// Share of a weapon hit's damage, how often it lands, and strikes whose share is averaged and multiplied in.
    pub hit: Option<[f64; 2]>,
    pub times: Option<f64>,
    pub strikes: Vec<String>,
    /// The hit also grows with spell power of this school.
    pub school: String,
    pub crit: [f64; 2],
    pub crit_damage: [f64; 2],
    /// A bigger hit for every point of a number.
    pub per: Option<PerStack>,
    /// Casts this spell instead of hitting.
    pub spell: String,
    pub level: [f64; 2],
    /// Seconds it takes, which are lost for swings; one swing if shorter.
    pub time: f64,
    pub cooldown: [f64; 2],
    /// Seconds the material adds to the cooldown, and the shortest one.
    pub material: String,
    pub least: f64,
    /// Takes the place of every so many attacks.
    pub every: Option<[f64; 2]>,
    /// Comes on top of the attack instead of replacing it.
    pub extra: bool,
    /// Goes on for as many hits as the player times well.
    pub chain: bool,
    /// Held down: seconds between two hits, for a share of max mana per second.
    pub hold: f64,
    pub mana: [f64; 2],
    /// Happens as often as the player says.
    pub rate: String,
    /// Projectiles of one throw. This is how the weapon attacks.
    pub shots: f64,
    pub when: String,
    /// Mastery levels at which this holds.
    pub levels: Option<[f64; 2]>,
    /// Masteries that repeat part of its damage.
    pub echoes: Vec<String>,
    /// Adds no damage.
    pub plain: bool,
    /// Why it is not counted.
    pub skip: String,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct PerStack {
    pub stack: String,
    pub each: [f64; 2],
    pub max: f64,
}

/// An attack of the spell engine: how much of the weapon's damage it deals, and how often.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Strike {
    pub formula: StrikeShare,
}
#[derive(Debug, Clone, Default, Deserialize)]
pub struct StrikeShare {
    pub weapon: f64,
    pub times: f64,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Effect {
    pub kind: String,
    pub v: Vec<f64>,
    #[serde(rename = "for")]
    pub target: String,
    pub when: String,
    pub perk: String,
    pub stack: String,
    pub spell: String,
    pub level: Vec<f64>,
    pub on: String,
    pub cooldown: Value,
    pub attr: String,
    pub op: Op,
    pub linked: bool,
    /// The timed effect it gives, by id and name.
    pub effect: String,
    pub name: String,
    pub stacks: Vec<f64>,
    pub max: Vec<f64>,
    pub seconds: Vec<f64>,
    pub mode: Mode,
    /// Given to the player and not to the enemy.
    #[serde(rename = "self")]
    pub own: bool,
    /// Part of a hit's damage that is dealt again.
    pub share: Vec<f64>,
    /// Only these spells set it off, by id or as `school:fire`.
    pub by: Vec<String>,
    /// Needs the class weapon in hand.
    pub weapon: bool,
}

impl Effect {
    /// Seconds between two uses at this rank.
    pub fn every(&self, rank: u8) -> Option<f64> {
        self.cooldown.as_f64().or_else(|| self.cooldown.get(usize::from(rank) - 1)?.as_f64()).filter(|s| *s > 0.0)
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct Perk {
    pub name: String,
    pub text: String,
    pub rank: u8,
    /// Several perks at this rank, of which one is chosen.
    pub choice: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Skill {
    pub name: String,
    pub text: String,
    pub kind: String,
    pub requires: String,
    pub ranks: Vec<String>,
    pub perks: Vec<Perk>,
    pub choices: Vec<String>,
    pub icon: Option<usize>,
    pub effects: Vec<Effect>,
    /// Never adds damage to one target.
    pub harmless: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct Class {
    pub id: String,
    pub name: String,
    pub weapon: String,
    pub lock: String,
    pub role: String,
    pub pitch: String,
    pub tags: String,
    pub skills: Vec<Skill>,
    /// What the class weapon does on its own button, as name and text.
    pub techniques: Vec<(String, String)>,
    /// Mastery tiers, each with two options.
    pub mastery: Vec<Vec<Mastery>>,
    pub pairs: Vec<(String, String)>,
    pub strengths: Vec<String>,
    pub watch_out: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Mastery {
    pub name: String,
    pub text: String,
    pub effects: Vec<Effect>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct PartSlot {
    pub key: String,
    pub name: String,
    pub fits: Vec<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct PartKind {
    pub name: String,
    #[serde(rename = "in")]
    pub places: Vec<String>,
    pub materials: Vec<String>,
    pub attrs: Vec<(String, Op, String)>,
    pub fire: BTreeMap<String, BTreeMap<String, Value>>,
    pub slots: Vec<PartSlot>,
    pub size: f64,
    pub two_handed: bool,
}

/// A kind of modular weapon the workshop starts from.
#[derive(Debug, Clone, Serialize)]
pub struct Weapon {
    pub id: String,
    pub name: String,
    pub group: String,
    pub hands: u8,
    pub part: Part,
    pub classes: Vec<String>,
}

/// Name, the part that makes it that weapon, the part it starts from, and parts to use instead of the usual ones.
type Recipe = (&'static str, &'static str, &'static str, &'static [&'static str]);
const WORKSHOP: [(&str, &[Recipe]); 9] = [
    (
        "Swords",
        &[
            ("Sword", "blade_sword", "handle_normal", &[]),
            ("Longsword", "blade_longsword", "handle_normal", &[]),
            ("Katana", "blade_katana", "handle_normal", &[]),
            ("Greatsword", "blade_greatsword", "handle_normal", &[]),
            ("Zweihänder", "blade_zweihaender", "handle_normal", &[]),
            ("Rapier", "blade_rapier", "handle_normal", &[]),
            ("Cutlass", "cutlass", "handle_normal", &[]),
            ("Cleaver", "cleaver", "handle_normal", &[]),
            ("Chain Blade", "blade_chain_blade", "handle_normal", &[]),
            ("Runic Blade", "blade_runic", "handle_normal", &[]),
            ("Runic Conductor", "blade_runic_conductor", "handle_normal", &[]),
        ],
    ),
    (
        "Daggers and sickles",
        &[
            ("Dagger", "blade_dagger", "handle_normal", &[]),
            ("Dirk", "blade_dirk", "handle_normal", &[]),
            ("Sickle", "blade_sickle", "handle_normal", &[]),
            ("War Sickle", "blade_war_sickle", "handle_normal", &[]),
        ],
    ),
    (
        "Polearms",
        &[
            ("Halberd", "blade_halberd", "handle_polearm", &[]),
            ("Glaive", "glaive", "handle_polearm", &[]),
            ("Spear", "blade_spear", "handle_polearm", &[]),
            ("Trident", "blade_trident", "handle_polearm", &[]),
            ("Scythe", "blade_scythe", "handle_polearm", &[]),
            ("Quarterstaff", "quarterstaff", "handle_polearm", &[]),
        ],
    ),
    (
        "Axes and hammers",
        &[
            ("Battleaxe", "blade_battleaxe", "handle_polearm", &[]),
            ("Greathammer", "blade_greathammer", "handle_polearm", &[]),
            ("Axe", "axe_front", "handle_tool", &[]),
            ("Lumber Axe", "axe_cutter", "handle_tool", &[]),
            ("Hammer", "hammer", "handle_tool", &[]),
            ("Mace", "tool_head_mace", "handle_tool", &[]),
            ("Maul", "tool_head_maul", "handle_tool", &[]),
            ("Saw", "saw", "handle_tool", &[]),
        ],
    ),
    (
        "Fist weapons",
        &[
            ("Claws", "handheld_claws", "handheld_handle", &[]),
            ("Katar", "handheld_katar", "handheld_handle", &[]),
            ("Knuckles", "handheld_knuckles", "handheld_handle", &[]),
            ("Gauntlets", "handheld_gauntlets", "handheld_handle", &[]),
            ("Crusher Cestus", "handheld_crusher_cestus", "handheld_handle", &[]),
            ("Tonfa", "handheld_tonfa", "handheld_handle", &[]),
            ("Chakram", "handheld_chakram", "handheld_handle", &[]),
        ],
    ),
    (
        "Bows and crossbows",
        &[
            ("Bow", "bow_arms_normal", "bow_handle_normal", &[]),
            ("Short Bow", "bow_arms_short", "bow_handle_normal", &[]),
            ("Long Bow", "bow_arms_long", "bow_handle_normal", &[]),
            ("Recurve Bow", "bow_arms_recurve", "bow_handle_normal", &[]),
            ("Straight Bow", "bow_arms_straight", "bow_handle_normal", &[]),
            ("Mini Bow", "bow_arms_mini", "bow_handle_normal", &[]),
            ("Crossbow", "crossbow_stock_normal", "crossbow_stock_normal", &[]),
            ("Magazine Crossbow", "crossbow_stock_magazine", "crossbow_stock_magazine", &[]),
            ("Rapidfire Crossbow", "crossbow_stock_rapidfire", "crossbow_stock_rapidfire", &[]),
            ("Repeater Crossbow", "crossbow_stock_repeater", "crossbow_stock_repeater", &[]),
            ("Stabilized Crossbow", "crossbow_stock_stabilized", "crossbow_stock_stabilized", &[]),
        ],
    ),
    (
        "Guns",
        &[
            ("Six Shooter", "firearm_body_six_shooter", "firearm_body_six_shooter", &[]),
            ("Revolver", "firearm_body_revolver", "firearm_body_revolver", &[]),
            ("Clockwork Rifle", "firearm_body_clockwork", "firearm_body_clockwork", &[]),
            ("Lever Action Rifle", "firearm_body_lever_action", "firearm_body_lever_action", &[]),
            ("Muzzleloader", "firearm_body_muzzleloader", "firearm_body_muzzleloader", &[]),
            ("Flintlock", "firearm_body_muzzleloader", "firearm_body_muzzleloader", &["firearm_barrel_short", "firearm_stock_quickdraw"]),
            ("Shotgun", "firearm_body_double_chamber", "firearm_body_double_chamber", &[]),
            ("Blunderbuss", "firearm_body_antique", "firearm_body_antique", &["firearm_barrel_antique_blunderbuss"]),
            ("Automatic Rifle", "firearm_body_automatic", "firearm_body_automatic", &[]),
            ("Semi-Automatic Rifle", "firearm_body_semi_automatic", "firearm_body_semi_automatic", &[]),
            ("Dynamite Launcher", "firearm_body_launcher", "firearm_body_launcher", &[]),
        ],
    ),
    (
        "Thrown weapons",
        &[
            ("Shuriken", "shuriken", "shuriken", &[]),
            ("Throwing Knife", "blade_throwing_knife", "handle_normal", &[]),
            ("Throwing Axe", "axe_throwing", "handle_normal", &[]),
        ],
    ),
    ("Whips and hooks", &[("Whip", "blade_whip", "handle_normal", &[]), ("Hookshot", "hookshot_head", "handle_normal", &[])]),
];

#[derive(Debug, Clone, Serialize)]
pub struct Material {
    pub id: String,
    pub name: String,
    pub hardness: f64,
    pub density: f64,
    pub flexibility: f64,
    pub groups: Vec<String>,
    pub icon: Option<usize>,
}

/// An amount per rarity: one number, or a lowest and highest roll.
#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(untagged)]
pub enum Amount {
    Fixed(f64),
    Range([f64; 2]),
}

impl Amount {
    pub fn at(&self, roll: Roll) -> f64 {
        match (self, roll) {
            (Amount::Fixed(v), _) => *v,
            (Amount::Range([lo, _]), Roll::Low) => *lo,
            (Amount::Range([lo, hi]), Roll::Middle) => (lo + hi) / 2.0,
            (Amount::Range([_, hi]), Roll::High) => *hi,
        }
    }
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Affix {
    pub id: String,
    pub name: String,
    pub fits: Vec<String>,
    pub attr: String,
    pub op: Op,
    pub values: BTreeMap<String, Amount>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct GemRow {
    pub fits: Vec<String>,
    pub on: String,
    /// `Affix` without its name: attribute, operation and values.
    pub attrs: Vec<Affix>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct Gem {
    pub id: String,
    pub name: String,
    pub unique: bool,
    pub bonuses: Vec<GemRow>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct EnchantKind {
    pub id: String,
    pub name: String,
    pub max: u8,
    pub text: String,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct NodeChoice {
    pub name: String,
    pub attr: String,
    pub v: f64,
    pub op: Op,
}

#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
struct NodeData {
    choices: Vec<NodeChoice>,
    stats: Vec<Bonus>,
    effects: Vec<Effect>,
}

/// What an enchantment adds to damage. `flat` and `more` count per level.
#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
pub struct EnchantEffect {
    #[serde(rename = "for")]
    pub target: String,
    pub flat: f64,
    pub base: f64,
    pub more: f64,
    /// Damage per second while burning.
    pub burn: f64,
    pub when: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Node {
    pub code: String,
    pub name: String,
    pub tree: String,
    pub keystone: bool,
    pub points: u32,
    pub text: String,
    /// Codes of nodes that cannot be taken together with this one.
    pub conflicts: Vec<String>,
    pub icon: Option<usize>,
    pub choices: Vec<NodeChoice>,
    pub stats: Vec<Bonus>,
    pub effects: Vec<Effect>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct SmallNode {
    pub id: String,
    pub tree: String,
    pub name: String,
    pub attr: String,
    pub v: f64,
    pub op: Op,
    pub max: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Elixir {
    pub id: String,
    pub name: String,
    pub icon: Option<usize>,
    #[serde(skip)]
    pub gives: Gives,
}

/// What an elixir does. Pairs are the lowest and the highest rarity.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Gives {
    pub seconds: Option<[f64; 2]>,
    /// Seconds between two uses at the lowest rarity.
    pub cooldown: f64,
    pub stats: Vec<Boost>,
    pub effects: Vec<(String, [f64; 2])>,
    /// Share of max mana given back.
    pub mana: Option<[f64; 2]>,
    /// Why it is not counted.
    pub why: String,
}
#[derive(Debug, Clone, Deserialize)]
pub struct Boost {
    pub attr: String,
    pub op: Op,
    pub v: [f64; 2],
}

/// Creatures that a spell calls to fight along.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Helper {
    pub count: Grow,
    /// One attack; the spell's own damage if left out.
    pub hit: Option<Formula>,
    /// Seconds between two attacks, and for how long they stay.
    pub every: Option<f64>,
    pub lasts: Option<f64>,
    /// Of the spell, where the guide has no numbers.
    pub cooldown: Option<f64>,
    pub mana: [f64; 2],
    pub ticks: f64,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct Pet {
    pub name: String,
    pub damage: f64,
    /// Spirit it takes to keep it.
    pub spirit: f64,
    pub tier: u8,
}

#[derive(Debug, Clone, Serialize)]
pub struct ArmorSet {
    pub id: String,
    pub items: Vec<String>,
    pub why: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Starter {
    pub class: String,
    pub name: String,
    pub role: String,
    pub combo: Vec<(String, String)>,
    pub why: String,
}

/// Something one skill starts and another uses, such as Bleeding.
#[derive(Debug, Clone, Default, Serialize)]
pub struct Mechanic {
    pub name: String,
    /// Class id and the skills that start it.
    pub makers: Vec<(String, Vec<String>)>,
    /// Class id and the skills that gain from it.
    pub users: Vec<(String, Vec<String>)>,
}

/// What still counts while the exploit switch is off.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Limits {
    /// Highest value per stat.
    pub stats: BTreeMap<String, f64>,
    /// Highest number for any stack counter.
    pub stacks: f64,
}

#[derive(Debug, Clone, Default, Deserialize)]
struct Slots {
    slots: BTreeMap<String, u32>,
    merged: BTreeMap<String, String>,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct Parts {
    roots: Vec<String>,
    modules: BTreeMap<String, PartKind>,
    materials: BTreeMap<String, Value>,
    class_parts: BTreeMap<String, Vec<String>>,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct PassiveData {
    nodes: BTreeMap<String, NodeData>,
    small: Vec<SmallNode>,
}

/// `[core stat, stat it raises, points per step, amount per step, operation]`
pub type CoreRow = (String, String, f64, f64, Op);

#[derive(Serialize)]
pub struct Catalog {
    pub items: Vec<Item>,
    pub spells: Vec<Spell>,
    pub classes: Vec<Class>,
    pub parts: BTreeMap<String, PartKind>,
    pub roots: Vec<String>,
    pub materials: Vec<Material>,
    pub affixes: Vec<Affix>,
    pub gems: Vec<Gem>,
    pub enchants: Vec<EnchantKind>,
    pub enchant_effects: BTreeMap<String, EnchantEffect>,
    pub passives: Vec<Node>,
    pub small: Vec<SmallNode>,
    pub elixirs: Vec<Elixir>,
    pub pets: Vec<Pet>,
    #[serde(skip)]
    pub helpers: BTreeMap<String, Helper>,
    pub sets: Vec<ArmorSet>,
    pub starters: Vec<Starter>,
    pub default_slots: BTreeMap<String, u32>,
    pub class_parts: BTreeMap<String, Vec<String>>,
    pub core: Vec<CoreRow>,
    pub mechanics: Vec<Mechanic>,
    #[serde(skip)]
    pub limits: Limits,
    /// Timed effects that change damage, by id.
    #[serde(skip)]
    pub buffs: BTreeMap<String, Buff>,
    /// Techniques by the weapon part they belong to.
    #[serde(skip)]
    pub techniques: BTreeMap<String, Vec<Technique>>,
    /// How skills and weapon techniques move, heal and hold, by `class/Skill` or `part/Technique`.
    #[serde(skip)]
    pub strengths: BTreeMap<String, Vec<Strength>>,
    #[serde(skip)]
    pub strikes: BTreeMap<String, Strike>,
    #[serde(skip)]
    icons: Vec<String>,
    #[serde(skip)]
    pub(super) guide: Value,
    #[serde(skip)]
    by_id: HashMap<String, usize>,
}

pub(super) fn text(v: &Value) -> String {
    v.as_str().unwrap_or("").trim().to_string()
}
pub(super) fn texts(v: &Value) -> Vec<String> {
    v.as_array().into_iter().flatten().map(text).collect()
}
fn pairs(v: &Value) -> Vec<(String, String)> {
    v.as_array().into_iter().flatten().map(|p| (text(&p[0]), text(&p[1]))).collect()
}
fn num(v: &Value) -> f64 {
    v.as_f64().unwrap_or(0.0)
}
fn icon(v: &Value) -> Option<usize> {
    v.as_u64().map(|n| n as usize)
}
pub(super) fn list(v: &Value) -> impl Iterator<Item = &Value> {
    v.as_array().into_iter().flatten()
}

/// Chances are plain numbers in the game, so 5% is added as 0.05 and is not a share of the base.
fn is_chance(attr: &str) -> bool {
    matches!(attr, "Critical chance" | "Spell crit chance" | "Dodge chance" | "Evasion chance" | "Life steal" | "Knockback resistance")
}

fn guide_stat(row: &Value) -> Bonus {
    let (attr, v, percent) = (text(&row[0]), num(&row[1]), num(&row[2]) > 0.0);
    // Critical damage is listed as "+75" without a percent sign but means 75%.
    match (percent, attr.as_str()) {
        (_, "Critical damage" | "Spell crit damage") => Bonus::new(&attr, Op::Add, v / 100.0),
        (true, a) if is_chance(a) => Bonus::new(a, Op::Add, v / 100.0),
        (true, a) => Bonus::new(a, Op::Base, v / 100.0),
        (false, a) => Bonus::new(a, Op::Add, v),
    }
}

fn guess_groups(id: &str) -> Vec<String> {
    const WOOD: [&str; 11] =
        ["acacia", "birch", "cherry", "crimson", "dark_oak", "jungle", "mangrove", "oak", "spruce", "warped", "bamboo"];
    let group = if id.ends_with("glass") || id == "light_blue" {
        "glass"
    } else if id.ends_with("wool") {
        "fabric"
    } else if WOOD.contains(&id) {
        "wood"
    } else if ["lapis", "prismarine"].contains(&id) {
        "crystal"
    } else if ["flint_and_steel", "pufferfish"].contains(&id) {
        return Vec::new();
    } else {
        "stone"
    };
    vec![group.into()]
}

impl Catalog {
    pub fn get() -> &'static Catalog {
        static CATALOG: OnceLock<Catalog> = OnceLock::new();
        CATALOG.get_or_init(Catalog::load)
    }

    /// Panics only if the data built into the program is broken, which the tests cover.
    fn load() -> Catalog {
        let json = GUIDE
            .split_once("<script id=\"data\" type=\"application/json\">")
            .and_then(|(_, r)| r.split_once("</script>"))
            .map(|(j, _)| j)
            .expect("build guide data");
        let mut guide: Value = serde_json::from_str(json).expect("build guide data");
        let slots: Slots = data!("slots");
        let parts: Parts = data!("parts");
        let mut passive: PassiveData = data!("passives");
        // Texts read by hand, where the files alone give a wrong or incomplete picture.
        let checked: BTreeMap<String, NodeData> = data!("passives_checked");
        let checked_nodes = checked.clone();
        for (code, n) in checked {
            passive.nodes.insert(code, n);
        }
        let mut numbers: HashMap<String, Value> = data!("spells");
        // Spells whose code was read by hand.
        let checked: BTreeMap<String, Value> = data!("spells_checked");
        for (id, by_hand) in checked {
            let n = numbers.entry(id).or_insert_with(|| Value::Object(Default::default()));
            for (key, v) in by_hand.as_object().expect("a spell's numbers") {
                n[key] = v.clone();
            }
        }
        let mut skills: HashMap<String, Vec<Effect>> = data!("skills");
        // Skills read by hand: their effects, or a word for "no damage".
        let checked: BTreeMap<String, Value> = data!("skills_checked");
        let mut harmless = BTreeSet::new();
        for (name, by_hand) in checked {
            if by_hand == "none" {
                harmless.insert(name);
            } else {
                skills.insert(name, serde_json::from_value(by_hand).expect("a skill's effects"));
            }
        }
        let mut mastery: HashMap<String, Vec<Effect>> = data!("mastery");
        let checked: HashMap<String, Vec<Effect>> = data!("mastery_checked");
        mastery.extend(checked);
        let mut affixes: Vec<Affix> = data!("affixes");
        affixes.retain(|a| !a.values.is_empty());
        let mut icons = match guide["ic"].take() {
            Value::Number(n) => vec![String::new(); n.as_u64().unwrap_or(0) as usize],
            all => texts(&all),
        };

        let mut items: Vec<Item> = list(&guide["it"]).map(|i| item(i, &slots.merged)).collect();
        add_curios(&mut items, &mut icons);
        let helpers: BTreeMap<String, Helper> = data!("helpers");
        let mut spells: Vec<Spell> = list(&guide["sp"]).map(|s| spell(s, numbers.get(s[0].as_str().unwrap_or("")))).collect();
        for s in &mut spells {
            if let Some(h) = helpers.get(&s.id).filter(|h| h.cooldown.is_some()) {
                (s.cooldown, s.mana, s.mana_per_level, s.cast_ticks) = (h.cooldown, Some(h.mana[0] + h.mana[1]), h.mana[1], h.ticks);
            }
        }
        let classes = list(&guide["cl"]).map(|c| class(c, &skills, &harmless, &mastery)).collect();
        let materials = list(&guide["mt"]).map(|m| {
            let id = text(&m[7]);
            let groups = parts.materials.get(&id).map(|d| texts(&d["groups"])).unwrap_or_else(|| guess_groups(&id));
            Material { name: text(&m[0]), hardness: num(&m[1]), density: num(&m[2]), flexibility: num(&m[3]), icon: icon(&m[5]), groups, id }
        });
        let more: Vec<Extra> = data!("passives_more");
        let first = icons.len();
        icons.extend(passive_pictures(more.iter().filter_map(|n| n.icon).max().map_or(0, |n| n + 1)));
        let more = more.into_iter().map(|n| {
            let d = checked_nodes.get(&n.code).cloned().unwrap_or(n.data);
            Node {
                code: n.code,
                name: n.name,
                tree: n.tree,
                keystone: false,
                points: n.points,
                text: n.text,
                conflicts: Vec::new(),
                icon: n.icon.map(|i| first + i),
                choices: d.choices,
                stats: d.stats,
                effects: d.effects,
            }
        });
        let passives = list(&guide["ks"]).map(|k| {
            let d = passive.nodes.get(k[0].as_str().unwrap_or("")).cloned().unwrap_or_default();
            Node {
                code: text(&k[0]),
                name: text(&k[1]),
                tree: text(&k[2]),
                keystone: k[3] == "keystone",
                points: num(&k[4]) as u32,
                text: text(&k[5]),
                conflicts: texts(&k[6]),
                icon: icon(&k[7]),
                choices: d.choices,
                stats: d.stats,
                effects: d.effects,
            }
        });
        let map = |v: &Value| v.as_object().cloned().unwrap_or_default();
        let elixirs = map(&guide["el"]);
        let mut gives: BTreeMap<String, Gives> = data!("elixirs");
        let elixirs = elixirs.iter().map(|(id, v)| Elixir { id: id.clone(), name: text(&v[0]), icon: icon(&v[1]), gives: gives.remove(id).unwrap_or_default() });
        let sets = map(&guide["as"]);
        let sets = sets.iter().map(|(id, s)| ArmorSet { id: id.clone(), items: texts(&s["ids"]), why: text(&s["why"]) });
        let starters = list(&guide["bd"]).map(|b| Starter {
            class: text(&b["c"]),
            name: text(&b["name"]),
            role: text(&b["role"]),
            combo: pairs(&b["combo"]),
            why: text(&b["why"]),
        });
        let mut default_slots = slots.slots;
        default_slots.retain(|s, n| *n > 0 && items.iter().any(|i| i.slots.contains(s)));
        Catalog {
            by_id: items.iter().enumerate().map(|(n, i)| (i.id.clone(), n)).collect(),
            spells,
            classes,
            materials: materials.collect(),
            passives: passives.chain(more).map(additive).collect(),
            elixirs: elixirs.collect(),
            sets: sets.collect(),
            starters: starters.collect(),
            small: passive.small.into_iter().map(|n| SmallNode { op: added(&n.attr, n.op), name: clean(&n.name), ..n }).collect(),
            parts: parts.modules,
            roots: parts.roots,
            class_parts: parts.class_parts,
            affixes,
            gems: data!("gems"),
            enchants: data!("enchantments"),
            enchant_effects: data!("enchant_effects"),
            core: data!("core"),
            limits: data!("exploit_limits"),
            buffs: data!("effects"),
            techniques: data!("techniques"),
            strengths: data!("strengths"),
            strikes: data!("strikes"),
            pets: data!("pets"),
            helpers,
            mechanics: mechanics(),
            items,
            default_slots,
            icons,
            guide,
        }
    }

    pub fn item(&self, id: &str) -> Option<&Item> {
        self.by_id.get(id).map(|&n| &self.items[n])
    }
    pub fn class(&self, id: &str) -> Option<&Class> {
        self.classes.iter().find(|c| c.id == id)
    }
    pub fn spell(&self, id: &str) -> Option<&Spell> {
        self.spells.iter().find(|s| s.id == id)
    }
    pub fn material(&self, id: &str) -> Option<&Material> {
        self.materials.iter().find(|m| m.id == id)
    }
    pub fn node(&self, code: &str) -> Option<&Node> {
        self.passives.iter().find(|n| n.code == code)
    }

    /// Slot id to its readable name.
    pub fn slot_name(&self, slot: &str) -> String {
        title_case(slot)
    }

    /// A picture as base64 PNG.
    pub fn icon(&self, n: usize) -> Option<&str> {
        self.icons.get(n).map(String::as_str)
    }

    /// The class weapon, assembled from parts that fit, in a mid-range metal.
    pub fn class_weapon(&self, class: &str) -> Option<Part> {
        // The Gunslinger's weapons are two bodies rather than one unlocked part.
        let wanted = match class {
            "gunslinger" => "firearm_body_six_shooter",
            _ => self.class_parts.get(class)?.first()?,
        };
        let mut roots: Vec<&String> = self.roots.iter().collect();
        // Plain handles first, so a katana does not end up on a tool handle.
        roots.sort_by_key(|r| !["handle_normal", "handle_polearm", "handheld_handle", "bow_handle_normal"].contains(&r.as_str()));
        let path = roots.iter().find_map(|r| self.path(r, wanted, 5))?;
        Some(self.assemble(&path))
    }

    /// Every kind of modular weapon, ready to use, with the classes it belongs to.
    pub fn weapons(&self) -> Vec<Weapon> {
        WORKSHOP
            .iter()
            .flat_map(|(group, list)| list.iter().map(move |w| (group, w)))
            .filter_map(|(group, (name, head, root, with))| {
                let mut part = self.assemble(&self.path(root, head, 3)?);
                for id in *with {
                    let slot = self.parts.get(*root)?.slots.iter().find(|s| s.fits.iter().any(|f| f == id))?;
                    part.slots.insert(slot.key.clone(), self.assemble(&[(String::new(), id.to_string())]));
                }
                let used: Vec<&str> = part.all().iter().map(|p| p.id.as_str()).collect();
                let of = |c: &&Class| match c.id.as_str() {
                    "gunslinger" => ["firearm_body_six_shooter", "firearm_body_clockwork"].contains(head),
                    // The Pirate's barrel fits many guns; only this one is called after the class weapon.
                    "pirate" => ["Flintlock", "Cutlass"].contains(name),
                    id => self.class_parts.get(id).is_some_and(|p| p.iter().any(|p| used.contains(&p.as_str()))),
                };
                let classes = self.classes.iter().filter(of).map(|c| c.name.clone()).collect();
                let held = Gear { parts: Some(part.clone()), ..Default::default() };
                let two = if head.starts_with("bow_") || head.starts_with("crossbow_") { !super::dps::one_handed_ranged(self, &held) } else { super::dps::takes_two_hands(self, &part) };
                let id = if *name == "Flintlock" { "modular:flintlock".into() } else { format!("modular:{head}") };
                Some(Weapon { id, name: name.to_string(), group: group.to_string(), hands: 1 + u8::from(two), part, classes })
            })
            .collect()
    }

    /// Whether a part can be made of this material.
    pub fn fits(&self, part: &str, m: &Material) -> bool {
        self.parts.get(part).is_some_and(|k| k.materials.is_empty() || k.materials.contains(&m.id) || m.groups.iter().any(|g| k.materials.contains(g)))
    }

    /// The same weapon with this material on every part that can take it.
    pub fn with_material(&self, whole: &Part, material: &str) -> Part {
        let mut part = whole.clone();
        if self.material(material).is_some_and(|m| self.fits(&part.id, m)) {
            part.material = material.into();
        }
        part.slots.values_mut().for_each(|p| *p = self.with_material(p, material));
        part
    }

    /// Slot keys and part ids that lead from `from` to `to`.
    fn path(&self, from: &str, to: &str, depth: usize) -> Option<Vec<(String, String)>> {
        // Shortest first, so the simplest weapon wins.
        (1..=depth).find_map(|d| self.path_of(from, to, d)).map(|mut p| {
            p.insert(0, (String::new(), from.to_string()));
            p
        })
    }
    fn path_of(&self, from: &str, to: &str, depth: usize) -> Option<Vec<(String, String)>> {
        if from == to {
            return Some(Vec::new());
        }
        if depth == 0 {
            return None;
        }
        self.parts.get(from)?.slots.iter().find_map(|s| {
            let (plain, special): (Vec<_>, Vec<_>) = s.fits.iter().partition(|f| f.ends_with("_normal"));
            plain.into_iter().chain(special).find_map(|f| {
                let mut rest = self.path_of(f, to, depth - 1)?;
                rest.insert(0, (s.key.clone(), f.clone()));
                Some(rest)
            })
        })
    }

    fn assemble(&self, path: &[(String, String)]) -> Part {
        let id = &path[0].1;
        let mut part = Part { id: id.clone(), material: self.default_material(id), slots: BTreeMap::new() };
        if path.len() > 1 {
            part.slots.insert(path[1].0.clone(), self.assemble(&path[1..]));
        }
        // Parts a weapon cannot work without: string, bow arms, barrel and magazine.
        for s in &self.parts[id].slots {
            let needed = ["String", "Stave", "Barrel", "Magazine", "Blade", "Stock"].iter().any(|n| s.name.contains(n));
            if needed && !part.slots.contains_key(&s.key) {
                if let Some(f) = s.fits.iter().find(|f| f.contains("normal") || f.contains("standard")).or(s.fits.first()) {
                    part.slots.insert(s.key.clone(), self.assemble(&[(String::new(), f.clone())]));
                }
            }
        }
        part
    }

    fn default_material(&self, part: &str) -> String {
        let groups = &self.parts[part].materials;
        let fits = |m: &&Material| m.groups.iter().any(|g| groups.contains(g));
        for id in ["diamond", "iron", "string", "leather", "oak"] {
            if let Some(m) = self.material(id).filter(|m| fits(m)) {
                return m.id.clone();
            }
        }
        self.materials.iter().find(fits).map(|m| m.id.clone()).unwrap_or_default()
    }

    /// One of the 25 class builds from the guide as an editable build.
    pub fn starter(&self, class: &str) -> Option<Build> {
        let b = list(&self.guide["bd"]).find(|b| b["c"] == class)?;
        let mut build = Build::new();
        build.name = format!("{} ({})", text(&b["name"]), self.class(class)?.name);
        build.notes = text(&b["why"]);

        let mut main = self.pick(class, &texts(&b["ord"]));
        main.mastery = list(&b["mast"]).map(|m| num(m) as u8 + 1).collect();
        build.classes.push(main);
        for (id, why) in pairs(&b["combo"]) {
            let Some(c) = self.class(&id) else { continue };
            let named = |s: &&Skill| why.contains(&s.name) || s.perks.iter().any(|p| why.contains(&p.name));
            let named: Vec<String> = c.skills.iter().filter(named).map(|s| s.name.clone()).collect();
            build.classes.push(self.pick(&id, &named));
        }

        build.weapon.parts = self.class_weapon(class);
        let set = &self.guide["as"][b["arm"].as_str().unwrap_or("")];
        for id in texts(&set["ids"]) {
            let kind = self.item(&id).map(|i| i.kind.clone()).unwrap_or_default();
            if let Some(n) = ARMOR.iter().position(|a| *a == kind) {
                build.armor[n].item = id;
            }
        }
        for (_, id) in pairs(&b["cur"]) {
            let Some(i) = self.item(&id) else { continue };
            let free = build.curios.iter().position(|c| c.gear.is_empty() && i.slots.contains(&c.slot));
            match (free, i.slots.first()) {
                (Some(n), _) => build.curios[n].gear.item = id,
                (None, Some(slot)) => {
                    build.curios.push(Curio { slot: slot.clone(), gear: Gear { item: id, ..Default::default() } })
                }
                _ => {}
            }
        }
        for g in texts(&self.guide["gt"][b["gem"].as_str().unwrap_or("")]) {
            let Some((id, place)) = g.split_once('|') else { continue };
            let gem = Upgrade { id: format!("apotheosis:{id}"), rarity: "mythic".into() };
            match place {
                "weapon" => build.weapon.gems.push(gem),
                "helmet" => build.armor[0].gems.push(gem),
                "chest" => build.armor[1].gems.push(gem),
                "armor" => build.armor[2].gems.push(gem),
                "boots" => build.armor[3].gems.push(gem),
                _ => {}
            }
        }
        build.passives = texts(&b["ks"]).into_iter().map(|code| Passive { code, choice: 0 }).collect();
        build.elixirs = texts(&b["elix"]);
        for id in texts(&b["sp"]) {
            if let Some(s) = self.spell(&id) {
                build.spells.push(SpellPick { level: s.max.max(1), id, hits: 1.0 });
            }
        }
        Some(build)
    }

    /// A class with these skills and everything they need at rank 5, and the first option of each choice.
    pub(super) fn pick(&self, id: &str, names: &[String]) -> ClassPick {
        let mut out = ClassPick { id: id.into(), ..Default::default() };
        let Some(class) = self.class(id) else { return out };
        let mut todo: Vec<&Skill> = class.skills.iter().filter(|s| names.iter().any(|n| fold(n) == fold(&s.name))).collect();
        while let Some(s) = todo.pop() {
            if out.skills.insert(s.name.clone(), 5).is_some() {
                continue;
            }
            todo.extend(class.skills.iter().filter(|r| r.name == s.requires));
            for option in s.first_options() {
                out.picks.insert(format!("{}|{option}", s.name));
            }
        }
        out
    }
}

impl Skill {
    /// The lists of names in `Rank 3, pick one: Thor or Njörðr`, with their rank.
    pub fn options(&self) -> Vec<(u8, Vec<String>)> {
        self.choices
            .iter()
            .filter_map(|c| {
                let (rank, names) = c.strip_prefix("Rank ")?.split_once(", pick one: ")?;
                let names = names.replace(" or ", ", ");
                Some((rank.parse().ok()?, names.split(", ").map(str::to_string).collect()))
            })
            .collect()
    }
    fn first_options(&self) -> Vec<String> {
        self.options().into_iter().filter_map(|(_, names)| names.into_iter().next()).collect()
    }
}

fn mechanics() -> Vec<Mechanic> {
    let classes: Vec<Value> = serde_json::from_str(CODEX).expect("class data");
    let mut out: Vec<Mechanic> = Vec::new();
    for c in &classes {
        for (key, makes) in [("creates", true), ("pays_off", false)] {
            for (name, skills) in c[key].as_object().into_iter().flatten() {
                let n = out.iter().position(|m| &m.name == name).unwrap_or_else(|| {
                    out.push(Mechanic { name: name.clone(), ..Default::default() });
                    out.len() - 1
                });
                let side = if makes { &mut out[n].makers } else { &mut out[n].users };
                side.push((text(&c["id"]), texts(skills)));
            }
        }
    }
    out
}

fn item(i: &Value, merged: &BTreeMap<String, String>) -> Item {
    let mut slots: Vec<String> = Vec::new();
    for s in texts(&i[13]) {
        let s = merged.get(&s).cloned().unwrap_or(s);
        if !slots.contains(&s) {
            slots.push(s);
        }
    }
    Item {
        id: text(&i[0]),
        name: text(&i[1]),
        source: text(&i[2]),
        category: text(&i[3]),
        kind: text(&i[4]),
        damage: i[5].as_f64(),
        speed: i[6].as_f64(),
        armor: num(&i[7]),
        toughness: num(&i[8]),
        knockback: num(&i[9]),
        stats: list(&i[10]).map(guide_stat).collect(),
        text: match &i[11] {
            Value::Array(_) => texts(&i[11]).join("\n"),
            v => text(v),
        },
        sources: texts(&i[12]),
        slots,
        icon: icon(&i[14]),
    }
}

/// The curios that the guide's list lacks, and the slots it lacks for items it has.
#[derive(Deserialize)]
struct Curios {
    items: Vec<FoundCurio>,
    slots: BTreeMap<String, Vec<String>>,
}

#[derive(Deserialize)]
struct FoundCurio {
    id: String,
    name: String,
    #[serde(rename = "mod")]
    source: String,
    kind: String,
    slots: Vec<String>,
    text: String,
    sources: Vec<String>,
    icon: Option<String>,
}

/// A curio whose code was read by hand.
#[derive(Deserialize)]
struct CheckedCurio {
    /// Set when the guide's list took the curio for a weapon.
    category: Option<String>,
    kind: Option<String>,
    stats: Vec<Bonus>,
}

/// A node of the passive tree that the build guide does not list.
#[derive(Deserialize)]
struct Extra {
    code: String,
    name: String,
    tree: String,
    points: u32,
    text: String,
    icon: Option<usize>,
    #[serde(flatten)]
    data: NodeData,
}

/// The browser gets these as files, so its engine only needs to know how many there are.
#[cfg(target_arch = "wasm32")]
fn passive_pictures(count: usize) -> Vec<String> {
    vec![String::new(); count]
}
#[cfg(not(target_arch = "wasm32"))]
fn passive_pictures(_: usize) -> Vec<String> {
    data!("passives_pictures")
}

/// Mana cost reduction starts at zero, where a share of the start would be nothing. The game adds these up.
fn added(attr: &str, op: Op) -> Op {
    if attr == "Mana cost reduction" { Op::Add } else { op }
}

fn additive(mut n: Node) -> Node {
    n.choices.iter_mut().for_each(|o| o.op = added(&o.attr, o.op));
    n.stats.iter_mut().for_each(|b| b.op = added(&b.attr, b.op));
    n
}

fn add_curios(items: &mut Vec<Item>, icons: &mut Vec<String>) {
    let found: Curios = data!("curios");
    for c in found.items {
        let icon = c.icon.map(|i| {
            icons.push(i);
            icons.len() - 1
        });
        items.push(Item {
            id: c.id,
            name: c.name,
            source: c.source,
            category: "Curio".into(),
            kind: c.kind,
            damage: None,
            speed: None,
            armor: 0.0,
            toughness: 0.0,
            knockback: 0.0,
            stats: Vec::new(),
            text: c.text,
            sources: c.sources,
            slots: c.slots,
            icon,
        });
    }
    let mut checked: BTreeMap<String, CheckedCurio> = data!("curios_checked");
    for i in items {
        i.slots.extend(found.slots.get(&i.id).into_iter().flatten().cloned());
        let Some(c) = checked.remove(&i.id) else { continue };
        i.stats = c.stats;
        i.kind = c.kind.unwrap_or(std::mem::take(&mut i.kind));
        if let Some(category) = c.category {
            (i.category, i.damage, i.speed) = (category, None, None);
        }
    }
    assert!(checked.is_empty(), "checked curios that are not items");
}

fn spell(s: &Value, numbers: Option<&Value>) -> Spell {
    let n = numbers.cloned().unwrap_or_default();
    Spell {
        id: text(&s[0]),
        name: text(&s[1]),
        school: text(&s[2]),
        max: num(&s[3]) as u8,
        cooldown: s[5].as_f64(),
        mana: s[6].as_f64(),
        mana_per_level: num(&s[7]),
        cast_ticks: num(&s[8]),
        cast: text(&s[9]),
        text: text(&s[10]),
        source: text(&s[12]),
        icon: icon(&s[13]),
        base: num(&n["base"]),
        per: num(&n["per"]),
        formula: serde_json::from_value(n["formula"].clone()).ok(),
        more: serde_json::from_value(n["more"].clone()).unwrap_or_default(),
        kind: text(&n["kind"]),
    }
}

fn class(c: &Value, skills: &HashMap<String, Vec<Effect>>, harmless: &BTreeSet<String>, mastery: &HashMap<String, Vec<Effect>>) -> Class {
    let id = text(&c["id"]);
    let slug = |s: &str| {
        let s: String = fold(s).chars().filter(|c| *c != '\'').map(|c| if c.is_alphanumeric() { c } else { ' ' }).collect();
        s.split_whitespace().collect::<Vec<_>>().join("_")
    };
    let read = |a: &Value| {
        let name = text(&a[0]);
        let mut s = Skill {
            effects: skills.get(&format!("{id}/{name}")).cloned().unwrap_or_default(),
            harmless: harmless.contains(&format!("{id}/{name}")),
            text: text(&a[1]),
            icon: icon(&a[3]),
            kind: text(&a[4]),
            requires: text(&a[5]),
            ranks: texts(&a[6]),
            choices: texts(&a[7]),
            perks: Vec::new(),
            name,
        };
        let options = s.options();
        s.perks = list(&a[2])
            .map(|p| {
                let (name, rank) = (text(&p[0]), num(&p[2]) as u8);
                Perk { choice: options.iter().any(|(_, names)| names.contains(&name)), text: text(&p[1]), name, rank }
            })
            .collect();
        s
    };
    Class {
        name: text(&c["n"]),
        weapon: text(&c["w"]),
        lock: text(&c["lk"]),
        role: text(&c["cx"][0]),
        pitch: text(&c["cx"][1]),
        tags: text(&c["cx"][2]),
        skills: list(&c["a"]).map(read).collect(),
        mastery: list(&c["m"])
            .map(|tier| {
                let option = |m: &Value| Mastery {
                    effects: mastery.get(&slug(m[0].as_str().unwrap_or(""))).cloned().unwrap_or_default(),
                    name: text(&m[0]),
                    text: text(&m[1]),
                };
                list(tier).map(option).collect()
            })
            .collect(),
        pairs: pairs(&c["pr"]),
        techniques: pairs(&c["tk"]),
        strengths: texts(&c["st"]),
        watch_out: texts(&c["wo"]),
        id,
    }
}

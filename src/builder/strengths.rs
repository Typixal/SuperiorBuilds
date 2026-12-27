//! How well skills and weapon techniques move, heal and hold enemies, for the ratings.
use super::catalog::Catalog;
use super::model::*;
use serde::Deserialize;

/// How fast one runs, in blocks per second.
const RUN: f64 = 5.6;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Gives {
    Mobility,
    Healing,
    /// Healing for a share of the weapon's damage.
    Leech,
    Control,
}

/// The same at every rank, or one number for each.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(untagged)]
pub enum Ranked {
    All(f64),
    Each([f64; 5]),
}
impl Ranked {
    pub fn at(self, rank: u8) -> f64 {
        match self {
            Ranked::All(v) => v,
            Ranked::Each(v) => v[usize::from(rank.clamp(1, 5)) - 1],
        }
    }
}

/// One thing that a skill does. The numbers come from the text of the skill.
#[derive(Debug, Clone, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Strength {
    pub gives: Gives,
    /// What sets it off, such as `hit` or `use`. `always` for what is on all the time.
    pub on: String,
    /// Mobility: blocks, or with `seconds` or `always` the added speed as a share. Healing: share of max health, per second with `seconds`
    /// or `always`. Leech: share of the weapon's damage. Control: with `seconds` or `always` the share of its movement that an enemy loses,
    /// otherwise the seconds lost.
    pub amount: Ranked,
    #[serde(default = "sure")]
    pub chance: Ranked,
    /// Seconds between two uses.
    #[serde(default = "none")]
    pub every: Ranked,
    #[serde(default = "none")]
    pub seconds: Ranked,
    /// The option of the skill that has it.
    #[serde(default)]
    pub pick: String,
}
fn sure() -> Ranked {
    Ranked::All(1.0)
}
fn none() -> Ranked {
    Ranked::All(0.0)
}

/// How often things happen in a fight, per second. All of these are assumed, and the same for every build.
pub fn tries(on: &str) -> Option<f64> {
    Some(match on {
        "hit" => 2.0,
        "spell" => 1.0,
        "hurt" => 0.5,
        "strike" => 0.3,
        "dash" | "roll" | "block" => 0.2,
        // What a skill sets off now and then, and kills.
        "skill" | "kill" => 0.1,
        "use" => f64::INFINITY,
        _ => return None,
    })
}

impl Strength {
    /// What it is worth each second on average.
    pub fn worth(&self, rank: u8) -> f64 {
        let (amount, seconds) = (self.amount.at(rank), self.seconds.at(rank));
        let Some(tries) = tries(&self.on) else { return amount };
        let tries = tries * self.chance.at(rank);
        if tries <= 0.0 {
            return 0.0;
        }
        let given = 1.0 / (self.every.at(rank) + 1.0 / tries);
        match (seconds > 0.0, self.gives) {
            (true, _) => amount * (given * seconds).min(1.0),
            (false, Gives::Mobility) => amount * given / RUN,
            (false, _) => amount * given,
        }
    }
}

/// The learned skills and the techniques of the weapon that give this, the strongest first.
pub fn found(c: &Catalog, b: &Build, gives: Gives) -> Vec<(String, f64)> {
    let skills = b.classes.iter().flat_map(|p| p.skills.iter().filter(|(_, rank)| **rank > 0).map(move |(s, rank)| (Some(p), p.id.as_str(), s.as_str(), *rank)));
    let parts = b.weapon.parts.iter().flat_map(|p| p.all());
    let techniques = parts.flat_map(|p| c.techniques.get(&p.id).into_iter().flatten().map(|t| (None, p.id.as_str(), t.name.as_str(), 5)));
    let mut out: Vec<(String, f64)> = Vec::new();
    for (class, id, name, rank) in skills.chain(techniques) {
        let all = c.strengths.get(&format!("{id}/{name}")).into_iter().flatten().filter(|s| s.gives == gives);
        let picked = |s: &&Strength| s.pick.is_empty() || class.is_some_and(|p| p.picks.contains(&format!("{name}|{}", s.pick)));
        let worth: f64 = all.filter(picked).map(|s| s.worth(rank)).sum();
        if worth > 0.0 && !out.iter().any(|(n, _)| n == name) {
            out.push((name.to_string(), worth));
        }
    }
    out.sort_by(|a, b| b.1.total_cmp(&a.1));
    out
}

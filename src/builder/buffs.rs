//! Timed effects: how strong they are on average while the fight goes on.
use super::model::*;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// The fight that the averages are taken over, in seconds.
const FIGHT: f64 = 60.0;

/// What one level or stack of an effect does. Read from the mods' code and the pack's glossary.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Buff {
    pub name: String,
    pub stats: Vec<Bonus>,
    /// The stats come from the enemy, such as less armor.
    pub target: bool,
    /// Works for whoever has it, although it is no stat.
    pub own: bool,
    /// More damage taken, and from what.
    pub taken: f64,
    #[serde(rename = "for")]
    pub kind: String,
    /// Damage per second and level.
    pub dot: f64,
    /// Damage per second at any level.
    pub burn: f64,
    /// Every `every` stacks explode for this many times the school's spell power.
    pub burst: f64,
    pub every: f64,
    pub school: String,
    /// A spell that hits set off, at the level of the effect or with a chance per stack.
    pub cast: String,
    pub on: String,
    pub chance: f64,
}

impl Buff {
    /// Whether the player needs the effect, and not the enemy.
    pub fn is_own(&self) -> bool {
        self.own || (!self.stats.is_empty() && !self.target)
    }
    /// Whether it changes the player's damage.
    pub fn matters(&self) -> bool {
        const DEFENSE: [&str; 5] = ["Movement speed", "Max health", "Armor", "Armor toughness", "Life steal"];
        self.stats.is_empty() || self.stats.iter().any(|b| !DEFENSE.contains(&b.attr.as_str()))
    }
}

/// How an effect behaves when it is given again.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Adds a stack and starts the time again.
    #[default]
    Stack,
    /// Sets the same level again.
    Level,
    /// Every stack has its own time.
    Own,
    /// Adds to the time that is left.
    Time,
}

/// One source of an effect.
#[derive(Debug, Clone, Default)]
pub struct Grant {
    pub mode: Mode,
    /// Chance of each try, and tries per second.
    pub chance: f64,
    pub rate: f64,
    pub seconds: f64,
    pub cooldown: f64,
    pub stacks: f64,
    pub max: f64,
}

impl Grant {
    /// How often the effect is given.
    pub fn per_second(&self) -> f64 {
        let tries = self.chance.min(1.0) * self.rate;
        if tries > 0.0 { 1.0 / (self.cooldown + 1.0 / tries) } else { 0.0 }
    }

    /// Share of the time with the effect, and the chance that it is given again before it runs out.
    fn up(&self) -> (f64, f64) {
        let tries = self.chance.min(1.0) * self.rate;
        let given = self.per_second();
        if given <= 0.0 || self.seconds <= 0.0 {
            return (0.0, 0.0);
        }
        let left = (self.seconds - self.cooldown).max(0.0);
        let (again, waited) = if self.chance >= 1.0 {
            (if left * tries >= 1.0 { 1.0 } else { 0.0 }, left.min(1.0 / tries))
        } else {
            let again = 1.0 - (-tries * left).exp();
            (again, again / tries)
        };
        ((given * (self.cooldown.min(self.seconds) + waited)).min(1.0), again)
    }

    pub fn uptime(&self) -> f64 {
        match self.mode {
            Mode::Stack | Mode::Level => self.up().0,
            Mode::Time => (self.per_second() * self.seconds).min(1.0),
            Mode::Own => 1.0 - (-self.per_second() * self.seconds).exp(),
        }
    }

    /// Average number of stacks, counting the time without the effect as zero.
    pub fn average(&self) -> f64 {
        let given = self.per_second() * self.stacks;
        if given <= 0.0 {
            return 0.0;
        }
        match self.mode {
            Mode::Level | Mode::Time => self.uptime() * self.stacks,
            Mode::Own => (given * self.seconds).min(self.max),
            Mode::Stack => {
                let (up, again) = self.up();
                let most = (self.max / self.stacks).max(1.0);
                let run = if again > 1.0 - 1e-9 { most } else { (1.0 - again.powf(most)) / (1.0 - again) };
                let steady = up * self.stacks * run;
                // It takes part of the fight to build up a high number.
                let top = self.max.max(self.stacks);
                let building = (top - self.stacks) / given;
                let ramp = if building < FIGHT { top * (1.0 - building / FIGHT / 2.0) } else { self.stacks + given * FIGHT / 2.0 };
                steady.min(ramp)
            }
        }
    }
}

/// What the last calculation found, for effects that depend on it.
#[derive(Debug, Clone, Default)]
pub struct Rates {
    pub weapon_hits: f64,
    pub melee: bool,
    pub spell_hits: f64,
    pub casts: f64,
    /// Casts of the strongest spell without a cast time.
    pub instants: f64,
    pub crits: f64,
    /// Casts and hits per second of the spells each skill sets off.
    pub skills: BTreeMap<String, (f64, f64)>,
    /// Casts and hits per second of each spell, by id and as `school:fire`.
    pub spells: BTreeMap<String, (f64, f64)>,
    /// Share of the time each condition about an effect holds, such as `target has rend`.
    pub up: BTreeMap<String, f64>,
    /// Average stacks of each timed effect, by name.
    pub stacks: BTreeMap<String, f64>,
}

impl Rates {
    /// How often one of these spells is cast or hits.
    pub fn of_spells(&self, on: &str, by: &[String]) -> f64 {
        let all = by.iter().filter_map(|s| self.spells.get(s));
        all.map(|(casts, hits)| if on.contains("hit") || on == "crit" { *hits } else { *casts }).sum()
    }

    /// How often something happens by itself while fighting.
    pub fn of(&self, on: &str) -> Option<f64> {
        Some(match on {
            "hit" => self.weapon_hits + self.spell_hits,
            "melee_hit" => if self.melee { self.weapon_hits } else { 0.0 },
            "projectile_hit" => if self.melee { 0.0 } else { self.weapon_hits },
            "spell_hit" => self.spell_hits,
            "cast" => self.casts,
            "instant" => self.instants,
            "crit" => self.crits,
            // Once per swing, shot or cast, no matter how much it hits.
            "attack" => self.weapon_hits + self.casts,
            _ => return None,
        })
    }
}

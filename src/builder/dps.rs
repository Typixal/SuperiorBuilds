//! Expected damage per second. Rules marked "pack" were read from the mod files.
use super::buffs::Rates;
use super::catalog::*;
use super::model::*;
use super::stats::*;
use serde::Serialize;

const TICKS: usize = 1200; // one minute
const BURST: usize = 200; // ten seconds
/// Pack: at least two ticks between two attacks.
const MAX_ATTACKS: f64 = 10.0;
/// Pack: holding two weapons attacks 20% faster.
const DUAL_SPEED: f64 = 1.2;
/// Pack: a swing hits up to four more targets, for down to half damage each.
const SWEEP_TARGETS: f64 = 4.0;
const SWEEP_PENALTY: f64 = 0.5;
/// Pack: Greater Beams turn 30% of max mana per second into damage, Lesser Beams 15%.
const GREATER_BEAM: f64 = 0.30;
const LESSER_BEAM: f64 = 0.15;

#[derive(Debug, Clone, Default, Serialize)]
pub struct Portion {
    pub name: String,
    pub dps: f64,
    pub share: f64,
    pub detail: String,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct WeaponLine {
    pub name: String,
    /// `melee`, `ranged`, `bullet` or `thrown`.
    pub kind: String,
    /// Damage of one hit before critical hits and armor.
    pub hit: f64,
    /// Hits per second.
    pub rate: f64,
    pub crit_chance: f64,
    pub crit_damage: f64,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct SpellLine {
    pub id: String,
    pub name: String,
    pub hit: f64,
    /// Hits of one cast on the target, and their damage together.
    pub hits: f64,
    pub cast: f64,
    /// Casts in one minute.
    pub casts: u32,
    pub dps: f64,
}

#[derive(Debug, Clone, Serialize)]
pub struct Situation {
    pub name: String,
    pub on: bool,
    pub from: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Source {
    pub from: String,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct Stat {
    pub name: String,
    pub value: f64,
    pub text: String,
    pub sources: Vec<Source>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Report {
    /// Average over one minute on one target.
    pub dps: f64,
    /// Average over one minute on the whole group.
    pub total: f64,
    /// Average over the first ten seconds.
    pub burst: f64,
    pub parts: Vec<Portion>,
    pub weapon: WeaponLine,
    pub spells: Vec<SpellLine>,
    pub stats: Vec<Stat>,
    pub situations: Vec<Situation>,
    pub stacks: Vec<Stack>,
    pub uncounted: Vec<String>,
    /// Chosen things that never deal damage themselves.
    pub no_damage: Vec<String>,
    pub notes: Vec<String>,
}

/// Average damage of a hit that can be critical. Pack: every full 100% is a sure critical hit,
/// and each further one has 85% of the damage of the one before.
pub fn crit_factor(mut chance: f64, mut damage: f64) -> f64 {
    let (mut average, mut so_far, mut left) = (0.0, 1.0, 1.0);
    damage = damage.min(HIGHEST);
    while chance > 0.0 && damage > 1.0 {
        let p = chance.min(1.0);
        average += left * (1.0 - p) * so_far;
        left *= p;
        so_far = (so_far * damage).min(HIGHEST);
        chance -= 1.0;
        damage *= 0.85;
    }
    average + left * so_far
}

/// Damage left after armor. Pack: `a / (a + armor)`, where big hits are blocked less.
pub fn through_armor(damage: f64, armor: f64, pierce: f64, shred: f64) -> f64 {
    let armor = (armor * (1.0 - shred.clamp(0.0, 1.0)) - pierce).max(0.0);
    let a = if damage < 20.0 { 10.0 } else { 10.0 + (damage - 20.0) / 2.0 };
    damage * a / (a + armor)
}

/// Pack: cast time and cooldown bonuses count fully up to 150% and then less and less.
pub fn soft_cap(x: f64) -> f64 {
    if x <= 1.5 {
        x
    } else {
        2.0 - 0.25 / (x - 1.0)
    }
}

/// How a weapon attacks, before the character's own bonuses to damage.
struct Weapon {
    kind: &'static str,
    hit: f64,
    rate: f64,
    two_handed: bool,
    note: Option<&'static str>,
}

struct Mods {
    increased: f64,
    more: f64,
    crit: f64,
}

struct Calc<'a> {
    c: &'a Catalog,
    b: &'a Build,
    s: &'a Sheet,
    /// Damage of one weapon hit, for spells that repeat it.
    swing: f64,
}

const TWO_HANDED: [&str; 17] = [
    "great", "claymore", "halberd", "glaive", "zweihaender", "polearm", "handle_long", "quarterstaff", "scythe", "spear", "warhammer",
    "maul", "longsword", "trident", "staff", "lance", "double axe",
];

/// Repeater crossbows and small guns fit in one hand each.
pub fn one_handed_ranged(c: &Catalog, gear: &Gear) -> bool {
    let Some(p) = &gear.parts else { return false };
    let ids: Vec<&str> = p.all().iter().map(|p| p.id.as_str()).collect();
    ids.contains(&"crossbow_stock_repeater") || (gear_kinds(c, "Weapon", gear) == ["firearm"] && !ids.iter().any(|i| i.contains("stock_long") || i.contains("stock_heavy")))
}

pub fn two_handed(c: &Catalog, gear: &Gear) -> bool {
    match &gear.parts {
        Some(p) => takes_two_hands(c, p),
        None => c.item(&gear.item).is_some_and(|i| named_two_handed(&i.name) || named_two_handed(&i.kind) || i.kind == "Hammer"),
    }
}
fn named_two_handed(s: &str) -> bool {
    TWO_HANDED.iter().any(|w| s.to_lowercase().contains(w))
}
pub fn takes_two_hands(c: &Catalog, whole: &Part) -> bool {
    let gun = |p: &Part| {
        p.id.starts_with("firearm_body") && ["stock_long", "stock_heavy"].iter().any(|s| whole.all().iter().any(|p| p.id.contains(s)))
            || c.parts.get(&p.id).and_then(|k| k.fire.get("action")).is_some_and(|a| a.get("twoHanded").and_then(serde_json::Value::as_bool) == Some(true))
    };
    whole.all().iter().any(|p| named_two_handed(&p.id) || c.parts.get(&p.id).is_some_and(|k| k.two_handed) || gun(p))
}

impl Calc<'_> {
    fn v(&self, attr: &str) -> f64 {
        self.s.value(attr)
    }

    fn weapon(&self) -> Weapon {
        let two_handed = two_handed(self.c, &self.b.weapon);
        let kind = self.b.weapon.parts.is_none().then(|| self.c.item(&self.b.weapon.item)).flatten().map(|i| i.kind.clone());
        let kinds = gear_kinds(self.c, "Weapon", &self.b.weapon);
        let has = |k: &str| kinds.contains(&k);
        if let (true, Some(p)) = (has("firearm"), &self.b.weapon.parts) {
            return self.firearm(p);
        }
        if has("bow") || has("crossbow") {
            return self.bow(has("crossbow"));
        }
        let throw = self.s.moves.iter().find(|m| m.shots > 0.0 && m.holds > 0.0);
        if has("throwable") || throw.is_some() {
            return Weapon {
                kind: "thrown",
                hit: self.v("Projectile damage") * self.v("Thrown damage"),
                rate: throw.map_or(1.0, |m| m.shots / (m.time + m.cooldown)),
                two_handed: false,
                note: Some("Thrown weapons: every throw hits, and the weapon is back in your hand for the next one. Attack damage does not raise a throw, only projectile and thrown damage do."),
            };
        }
        let (mut hit, mut rate) = (self.v("Attack damage"), self.v("Attack speed").min(MAX_ATTACKS));
        let mut note = None;
        if let Some((off_hit, off_rate)) = self.offhand(two_handed) {
            hit = (hit + off_hit) / 2.0;
            rate = (2.0 / (1.0 / rate + 1.0 / off_rate) * DUAL_SPEED).min(MAX_ATTACKS);
            note = Some("Two weapons: attacks alternate between the hands and come 20% faster.");
        } else if kind.as_deref() == Some("Tome") {
            note = Some("Tomes only count as a plain melee hit.");
        }
        Weapon { kind: "melee", hit, rate, two_handed, note }
    }

    /// Damage and speed of the weapon in the other hand, if both can be used together.
    fn offhand(&self, two_handed_main: bool) -> Option<(f64, f64)> {
        let (c, off) = (self.c, &self.b.offhand);
        let titan = self.b.passives.iter().any(|p| p.code == "TITANS_GRIP");
        if off.is_empty() || self.b.weapon.is_empty() || (!titan && (two_handed_main || two_handed(c, off))) {
            return None;
        }
        let (damage, speed) = match &off.parts {
            Some(p) => {
                // The offhand's own damage and speed, as if it were the only weapon.
                let alone = Build { weapon: Gear { parts: Some(p.clone()), ..Default::default() }, ..Build::new() };
                let s = Sheet::of(c, &alone);
                (s.value("Attack damage"), s.value("Attack speed"))
            }
            None => {
                let i = c.item(&off.item).filter(|i| i.category == "Weapon")?;
                (i.damage?, i.speed.unwrap_or(4.0))
            }
        };
        if gear_kinds(c, "Offhand", off).iter().any(|k| ["bow", "crossbow", "firearm", "throwable", "shield"].contains(k)) || speed <= 0.0 {
            return None;
        }
        // Swap the main weapon's own share for the offhand's and keep everything else.
        let main = |attr: &str| -> f64 {
            let name = gear_name(c, &self.b.weapon);
            let own = |l: &&Line| l.bonus.attr == attr && l.bonus.op == Op::Add && l.from.starts_with(&name) && !is_upgrade(c, &l.from);
            self.s.lines.iter().filter(own).map(|l| l.bonus.v).sum()
        };
        let hit = self.s.value_from("Attack damage", damage - main("Attack damage"));
        let rate = self.s.value_from("Attack speed", speed - main("Attack speed")).min(MAX_ATTACKS);
        (rate > 0.0).then_some((hit, rate))
    }

    /// Pack: arrow damage times launch speed, scaled by ranged damage; launch speed itself cancels out.
    fn bow(&self, crossbow: bool) -> Weapon {
        let (speed, ticks, own) = if crossbow { (3.15, 25.0, "Crossbow damage") } else { (3.0, 20.0, "Bow damage") };
        let hit = (2.0 + self.v("Projectile damage")) * (speed + self.v("Projectile speed")).max(0.1);
        let mut hit = hit * self.v("Ranged damage") * self.v("Arrow damage") * self.v(own);
        let mut draw = (ticks - self.v_signed("Bow draw time")).max(5.0);
        // Pack: some bows give their damage per shot outright and take longer to draw.
        let item = self.c.item(&self.b.weapon.item);
        let whole = item.and_then(|i| i.stats.iter().find(|s| s.attr == "Ranged damage" && s.op == Op::Add)).map(|s| s.v);
        if let Some(damage) = whole {
            hit = damage * self.s.value_from("Ranged damage", 1.0 - damage) * self.v("Arrow damage") * self.v(own);
            let (all, extra) = if self.b.weapon.item.contains("heavy_crossbow") { (25.0, 15.0) } else { (20.0, 10.0) };
            draw = all + extra;
        }
        let mut rate = 20.0 / draw * self.v("Draw speed").max(0.05) * self.v("Ranged preparation speed") * self.v("Ranged haste").max(0.05);
        let mut note = Some("Bows and crossbows: every shot is fully drawn and hits.");
        if let Some(r) = self.b.weapon.parts.as_ref().and_then(|p| self.repeater(p)) {
            rate = r;
            note = Some("Repeater crossbow: the best steady rate of fire between spinning up and overheating.");
        }
        Weapon { kind: "ranged", hit, rate: rate.min(20.0), two_handed: true, note }
    }

    /// Like `v`, for stats where less than zero has a meaning.
    fn v_signed(&self, attr: &str) -> f64 {
        self.s.lines.iter().filter(|l| l.bonus.attr == attr && l.bonus.op == Op::Add).map(|l| l.bonus.v).sum()
    }

    fn repeater(&self, p: &Part) -> Option<f64> {
        let f = |k: &str| fire_value(self.c, p, "repeatercrossbow", k);
        let (top, heat, cool) = (f("maximumShotsPerSecond")?, f("heatGainPerArrowPercentagePoints")?, f("baseHeatDecayPercentagePointsPerTick")? * 20.0);
        let steady = (cool / heat).min(top);
        // Or fire at full speed until it overheats, then wait.
        let firing = 100.0 / (top * heat - cool).max(0.01);
        let bursts = top * firing / (firing + f("overheatDurationTicks")? / 20.0);
        Some(steady.max(bursts))
    }

    fn firearm(&self, p: &Part) -> Weapon {
        let f = |g: &str, k: &str| fire_value(self.c, p, g, k);
let two_handed = takes_two_hands(self.c, p);
        let mut magazine = f("magazine", "capacity");
        let mut note = "Firearms: every shot hits, and time to reload is included.";
        let (hit, cycle, reload) = if let Some(damage) = f("action", "damage") {
            magazine = magazine.or(f("action", "capacity"));
            if f("pattern", "count").is_some_and(|n| n > 1.0) {
                note = "Shotguns: the shot's damage is taken as the total of all pellets, and all of them hit.";
            }
            (damage, f("action", "cycleTicks"), f("action", "reloadTicks"))
        } else if let Some(damage) = f("barrel", "damagePerProjectile") {
            let pellets = f("barrel", "projectilesPerSubShot").unwrap_or(1.0) * f("barrel", "burstCount").unwrap_or(1.0);
            (damage * pellets, f("receiver", "shotCooldownTicks"), f("receiver", "reloadCooldownTicks"))
        } else {
            magazine = f("all", "magazineCapacity");
            let damage = f("all", "damagePerProjectile").unwrap_or(0.0) * f("all", "projectilesPerShot").unwrap_or(1.0);
            (damage, f("all", "shotCooldownTicks"), f("all", "reloadCooldownTicks"))
        };
        let shots = (magazine.unwrap_or(1.0) * self.v("Firearm magazine capacity")).floor().max(1.0);
        let reload = reload.unwrap_or(40.0) * f("magazine", "reloadTimeMultiplier").unwrap_or(1.0) / (self.v("Reload speed multiplier") * self.v("Ranged preparation speed")).max(0.05);
        let cycle = (cycle.unwrap_or(10.0) / self.v("Fire rate").max(0.05)).max(1.0);
        Weapon {
            kind: "bullet",
            hit: hit * self.v("Firearm damage"),
            rate: shots / ((shots - 1.0) * cycle + reload.max(cycle)) * 20.0,
            two_handed,
            note: Some(note),
        }
    }

    /// Everything that raises damage of this kind. `spell` is the spell's id, and `skill` what set it off, if any.
    fn mods(&self, kind: &str, spell: &str, skill: &str) -> Mods {
        let school = if kind == "spell" { self.c.spell(spell).map(|s| s.school.to_lowercase()) } else { None };
        let mut m = Mods { increased: 0.0, more: 1.0, crit: 1.0 };
        for e in self.s.effects.iter().filter(|e| e.active) {
            let fits = match e.target.as_str() {
                "any" => true,
                "ranged" => ["ranged", "thrown", "bullet"].contains(&kind),
                t => t == kind || (kind == "spell" && t.strip_suffix(" spell").is_some_and(|t| school.as_deref() == Some(t))),
            };
            if !fits || (e.own && e.from != skill) || (!e.spell.is_empty() && e.spell != spell) {
                continue;
            }
            match e.kind.as_str() {
                "increased" => m.increased += e.v,
                "more" => m.more = (m.more * (1.0 + e.v).max(0.0)).min(HIGHEST),
                "crit chance" => m.crit += e.v,
                _ => {}
            }
        }
        m
    }

    /// Flat and multiplied damage from the weapon's enchantments, and burning damage per second.
    fn enchants(&self, kind: &str) -> (f64, f64, f64) {
        let (mut flat, mut more, mut burn) = (0.0, 1.0, 0.0f64);
        for (e, k) in self.enchant_effects() {
            let fits = if k.target == "ranged" { kind == "ranged" } else { k.target == kind };
            if !fits || !(k.when.is_empty() || self.b.switches.contains(&k.when)) {
                continue;
            }
            let level = f64::from(e.level);
            flat += k.base + k.flat * level;
            more = (more * (1.0 + k.more * level)).min(HIGHEST);
            burn = burn.max(k.burn);
        }
        (flat, more, burn)
    }
    fn enchant_effects(&self) -> impl Iterator<Item = (&Enchant, &EnchantEffect)> {
        let on = self.b.weapon.enchants.iter().filter(|e| e.level > 0);
        on.filter_map(|e| Some((e, self.c.enchant_effects.get(&e.id)?)))
    }

    /// What is left of one hit on the target after critical hits and armor.
    fn lands(&self, damage: f64, crit: f64) -> f64 {
        let t = &self.b.target;
        through_armor(damage, t.armor, self.v("Armor pierce"), self.v("Armor shred")) * crit
    }

    /// The spell's main hit, the number of hits of one cast, and their damage together.
    fn spell_cast(&self, s: &Spell, level: f64, skill: &str) -> Option<(f64, f64, f64)> {
        let main = s.formula.as_ref()?;
        let school = self.school(&s.school);
        let mult = self.v("Spell power") * school;
        let power = (s.base + s.per * (level - 1.0)) * mult;
        let m = self.mods("spell", &s.id, skill);
        let one = |f: &Formula| {
            let plain = f.add.at(level) + f.level.at(level) * level + f.weapon.at(level) * self.v("Attack damage");
            let echo = (f.echo.at(level) * self.swing + f.blade.at(level) * self.v("Attack damage")) * mult;
            (plain + echo + f.power.at(level) * power + f.mult.at(level) * mult + f.school.at(level) * school) * (1.0 + m.increased) * m.more
        };
        let (mut hits, mut all) = (0.0, 0.0);
        for f in std::iter::once(main).chain(&s.more) {
            let times = f.times.at(level).max(0.0);
            hits += times;
            all += one(f) * times;
        }
        Some((one(main), hits, all))
    }
    /// Hits and damage on the target of a spell that something else sets off.
    fn triggered(&self, e: &Active) -> Option<(f64, f64)> {
        let sp = self.c.spell(&e.spell)?;
        let (_, hits, all) = self.spell_cast(sp, f64::from(e.level.max(1)), &e.from)?;
        Some((hits, self.lands(all, self.spell_crit(&sp.id, &e.from))))
    }
    /// Damage on the target of one use of a weapon technique.
    fn technique(&self, m: &Move, hit: f64, chance: f64) -> f64 {
        if let Some(sp) = self.c.spell(&m.spell) {
            return self.spell_cast(sp, m.level.max(1.0), &m.name).map_or(0.0, |(_, _, all)| self.lands(all, self.spell_crit(&sp.id, &m.name)));
        }
        let strike = if m.strike { self.v("Strike damage") } else { 1.0 };
        let magic = if m.school.is_empty() { 1.0 } else { self.v("Spell power") * self.school(&m.school) };
        self.lands(hit * m.hit * magic * strike, crit_factor(chance + m.crit, self.v("Critical damage") + m.crit_damage))
    }
    /// One attack of the creatures a spell calls, all of them together, and attacks per second.
    fn helpers(&self, sp: &Spell, level: f64) -> Option<(f64, f64)> {
        let h = self.c.helpers.get(&sp.id)?;
        let f = h.hit.as_ref().or(sp.formula.as_ref())?;
        let power = (sp.base + sp.per * (level - 1.0)) * self.v("Spell power") * self.school(&sp.school);
        let hit = f.add.at(level) + f.level.at(level) * level + f.power.at(level) * power;
        let hit = hit * self.v("Summon damage") * self.v("Summon attack damage multiplier") * self.v("Pet attack damage multiplier");
        Some((self.bites(hit) * h.count.at(level).floor().max(1.0), self.v("Summoned pet attack speed") / h.every.unwrap_or(1.0)))
    }
    /// What armor leaves of a pet's attack.
    fn bites(&self, hit: f64) -> f64 {
        through_armor(hit, self.b.target.armor, self.v("Summoned pet armor pierce"), self.v("Summoned pet armor shred"))
    }
    fn school(&self, school: &str) -> f64 {
        if school.is_empty() {
            return 1.0;
        }
        self.v(&format!("{} spell power", crate::text::title_case(school)))
    }
    /// Spells roll their own critical hit and then the general one.
    fn spell_crit(&self, id: &str, skill: &str) -> f64 {
        let chance = (self.v("Spell crit chance") - 1.0).clamp(0.0, 1.0);
        let own = 1.0 + chance * (self.v("Spell crit damage") - 1.0).max(0.0);
        own * crit_factor(self.v("Critical chance") * self.mods("spell", id, skill).crit, self.v("Critical damage"))
    }
}

fn is_upgrade(c: &Catalog, from: &str) -> bool {
    let name = from.rsplit(": ").next().unwrap_or("");
    c.gems.iter().any(|g| g.name == name) || c.affixes.iter().any(|a| a.name == name)
}

fn beam_share(id: &str) -> Option<f64> {
    let id = id.strip_prefix("superior_lib:").filter(|i| i.ends_with("_beam"))?;
    id.starts_with("greater_").then_some(GREATER_BEAM).or(id.starts_with("lesser_").then_some(LESSER_BEAM))
}

/// A spell ready to be cast in the simulated minute.
struct Cast {
    line: usize,
    /// Damage of the whole cast on one target; per tick for a beam.
    damage: f64,
    ticks: usize,
    cooldown: usize,
    /// Mana per cast; per tick for a beam.
    mana: f64,
    beam: bool,
    /// Damage per second of the creatures it calls, for as long as they stay.
    helpers: Option<f64>,
    ready: usize,
}

/// Only the average damage per second, for comparing many builds quickly.
pub fn quick(c: &Catalog, b: &Build) -> f64 {
    settle(c, b).1.dps
}

/// Works out the build again with what the last round found, until buffs and hits fit each other.
fn settle(c: &Catalog, b: &Build) -> (Sheet, Report) {
    const ROUNDS: usize = 5;
    let mut s = Sheet::of(c, b);
    let (mut r, mut rates) = measure(c, b, &s);
    for _ in 0..ROUNDS {
        if !s.waits {
            break;
        }
        s = Sheet::with(c, b, &rates);
        let before = r.dps;
        let up = std::mem::take(&mut rates.up);
        (r, rates) = measure(c, b, &s);
        if (r.dps - before).abs() <= before * 1e-3 && up == rates.up {
            break;
        }
    }
    (s, r)
}

pub fn report(c: &Catalog, b: &Build) -> Report {
    let (s, mut r) = settle(c, b);
    r.stats = stats(&s);
    r.situations = situations(&Calc { c, b, s: &s, swing: 0.0 });
    r.stacks = s.stacks;
    r.no_damage.extend(s.no_damage);
    r.uncounted.extend(s.uncounted);
    r.uncounted.sort();
    r.uncounted.dedup();
    r
}

fn measure(c: &Catalog, b: &Build, s: &Sheet) -> (Report, Rates) {
    let mut k = Calc { c, b, s, swing: 0.0 };
    let mut r = Report::default();
    let count = f64::from(b.target.count.max(1));

    // One weapon hit.
    let w = k.weapon();
    let m = k.mods(w.kind, "", "");
    let (flat, ench, burn) = k.enchants(w.kind);
    let hand = match (w.kind, w.two_handed) {
        ("melee", true) => "Two handed",
        ("melee", false) => "One handed",
        _ => "",
    };
    let (hand_damage, hand_speed) = match hand {
        "" => (1.0, 1.0),
        h => (k.v(&format!("{h} melee damage")), k.v(&format!("{h} attack speed"))),
    };
    let hit = (w.hit * hand_damage + flat) * (1.0 + m.increased) * m.more * ench;
    k.swing = hit;
    let rate = if w.kind == "melee" { (w.rate * hand_speed).min(MAX_ATTACKS) } else { w.rate };
    let chance = k.v("Critical chance") * m.crit;
    let crit = crit_factor(chance, k.v("Critical damage"));
    let extra = k.v("Fire damage") + k.v("Cold damage") + k.v("Current hp damage") * b.target.health / 2.0;
    let landed = k.lands(hit, crit) + k.lands(extra, 1.0);
    let sweep = if w.kind == "melee" { (count - 1.0).min(SWEEP_TARGETS) } else { 0.0 };
    let swing_all = (1.0 + sweep) * (1.0 - SWEEP_PENALTY * sweep / SWEEP_TARGETS);

    // Spells.
    let (max_mana, regen) = (k.v("Max mana"), k.v("Max mana") * MANA_PER_SECOND / 20.0 * k.v("Mana regen"));
    let blood = b.passives.iter().any(|p| p.code == "WK01");
    let cheaper = if blood { 0.0 } else { (1.0 - k.v("Mana cost reduction")).max(0.0) };
    let faster = |attr: &str| (2.0 - soft_cap(k.v(attr))).max(0.0);
    let mut casts: Vec<Cast> = Vec::new();
    let mut hits_per_cast: Vec<f64> = Vec::new();
    for pick in &b.spells {
        let Some(sp) = c.spell(&pick.id) else { continue };
        let level = f64::from(pick.level.max(1));
        let line = r.spells.len();
        let crit = k.spell_crit(&sp.id, "");
        let cooldown = (sp.cooldown.unwrap_or(1.0) * 20.0 * faster("Cooldown reduction")).round().max(1.0) as usize;
        if let Some(share) = beam_share(&sp.id) {
            let m = k.mods("spell", &sp.id, "");
            let per_tick = max_mana * share / 20.0;
            let hit = per_tick * (0.99 + 0.2 * level) * k.v("Spell power") * k.school(&sp.school) * (1.0 + m.increased) * m.more;
            let cooldown = (24.0 * 20.0 * faster("Cooldown reduction")).round() as usize;
            casts.push(Cast { line, damage: k.lands(hit, crit), ticks: 1, cooldown, mana: per_tick * cheaper, beam: true, helpers: None, ready: 0 });
            r.spells.push(SpellLine { id: sp.id.clone(), name: sp.name.clone(), hit, hits: 1.0, cast: hit, ..Default::default() });
            hits_per_cast.push(1.0);
            continue;
        }
        if let Some((hit, per_second)) = k.helpers(sp, level) {
            // Calling them again while they fight would not add more.
            let stay = c.helpers[&sp.id].lasts.unwrap_or(600.0) * 20.0;
            let mana = (sp.mana.unwrap_or(0.0) + sp.mana_per_level * (level - 1.0)) * cheaper;
            let ticks = (sp.cast_ticks * faster("Cast speed")).round() as usize;
            let steady = hit * per_second * pick.hits.max(0.0);
            casts.push(Cast { line, damage: steady * 60.0, ticks, cooldown: cooldown.max(stay as usize), mana, beam: false, helpers: Some(steady), ready: 0 });
            r.spells.push(SpellLine { id: sp.id.clone(), name: sp.name.clone(), hit, hits: per_second * 60.0, cast: steady * 60.0, ..Default::default() });
            hits_per_cast.push(0.0);
            continue;
        }
        let Some((hit, times, all)) = k.spell_cast(sp, level, "") else {
            if sp.kind == "none" {
                r.no_damage.push(sp.name.clone());
            } else {
                r.uncounted.push(format!("{} (its damage could not be read)", sp.name));
            }
            continue;
        };
        let channel = sp.cast == "Channelled";
        let casts_landing = pick.hits.max(0.0) * if channel { (sp.cast_ticks / 10.0).floor().max(1.0) } else { 1.0 };
        let ticks = if channel { sp.cast_ticks } else { sp.cast_ticks * faster("Cast speed") };
        let mana = (sp.mana.unwrap_or(0.0) + sp.mana_per_level * (level - 1.0)) * cheaper;
        casts.push(Cast { line, damage: k.lands(all, crit) * casts_landing, ticks: ticks.round() as usize, cooldown, mana, beam: false, helpers: None, ready: 0 });
        let hits = times * casts_landing;
        r.spells.push(SpellLine { id: sp.id.clone(), name: sp.name.clone(), hit, hits, cast: all * casts_landing, ..Default::default() });
        hits_per_cast.push(hits);
    }
    let instants: Vec<String> = casts.iter().filter(|c| c.ticks == 0 && !c.beam && c.helpers.is_none()).map(|c| r.spells[c.line].id.clone()).collect();
    // The best use of time first. A spell slower than the weapon is not worth stopping for.
    casts.retain(|c| c.damage > 0.0 && (c.ticks == 0 || c.damage / c.ticks as f64 * 20.0 > landed * rate));
    let worth = |c: &Cast| c.damage / c.ticks.max(1) as f64;
    casts.sort_by(|a, b| worth(b).total_cmp(&worth(a)));

    // One minute, tick by tick: cast what is ready and affordable, swing the weapon otherwise.
    let mut mana = max_mana;
    let mut spent = 0.0;
    let mut spell_damage = vec![0.0; r.spells.len()];
    let (mut busy, mut beaming, mut free, mut free_burst, mut burst) = (0usize, None::<usize>, 0usize, 0usize, 0.0);
    for t in 0..TICKS {
        mana = (mana + regen).min(max_mana);
        if let Some(n) = beaming {
            let c: &mut Cast = &mut casts[n];
            if mana < c.mana || max_mana <= 0.0 {
                c.ready = t + c.cooldown;
                beaming = None;
            } else {
                mana -= c.mana;
                spent += c.mana;
                spell_damage[c.line] += c.damage;
                burst += if t < BURST { c.damage } else { 0.0 };
                continue;
            }
        }
        if t < busy {
            continue;
        }
        // Instant spells take no time, so several can go off at once.
        for n in 0..casts.len() {
            let c = &mut casts[n];
            // A beam waits for a full bar, or it would stutter.
            let enough = if c.beam { mana >= (max_mana * 0.99).max(c.mana) && max_mana > 0.0 } else { mana >= c.mana };
            if c.ready > t || !enough {
                continue;
            }
            r.spells[c.line].casts += 1;
            if c.beam {
                beaming = Some(n);
                break;
            }
            mana -= c.mana;
            spent += c.mana;
            c.ready = t + c.ticks + c.cooldown;
            if let Some(steady) = c.helpers {
                let left = |end: usize| end.saturating_sub(t + c.ticks) as f64 / 20.0;
                spell_damage[c.line] += steady * left(TICKS);
                burst += steady * left(BURST);
            } else if t + c.ticks < TICKS {
                spell_damage[c.line] += c.damage;
                burst += if t + c.ticks < BURST { c.damage } else { 0.0 };
            }
            if c.ticks > 0 {
                busy = t + c.ticks;
                break;
            }
        }
        if t >= busy && beaming.is_none() {
            free += 1;
            free_burst += usize::from(t < BURST);
        }
    }

    // Totals.
    let minute = TICKS as f64 / 20.0;
    let share = free as f64 / TICKS as f64;
    let mut parts: Vec<(Portion, f64)> = Vec::new();
    let mut add = |name: String, dps: f64, all: f64, detail: String| {
        if dps > 0.0 {
            parts.push((Portion { name, dps, share: 0.0, detail }, all));
        }
    };
    let name = if b.weapon.is_empty() { "Fists".to_string() } else { gear_name(c, &b.weapon) };
    // Techniques of the weapon, the ones that gain most over plain attacks first.
    let mut time = share;
    let mut weaker = Vec::new();
    let mut moves: Vec<(&Move, f64)> = s.moves.iter().filter(|m| m.shots == 0.0 && m.holds > 0.0).map(|m| (m, k.technique(m, hit, chance))).collect();
    moves.sort_by(|a, b| (b.1 / b.0.time.max(1.0 / rate)).total_cmp(&(a.1 / a.0.time.max(1.0 / rate))));
    let mut uses_of: Vec<(&Move, f64, f64)> = Vec::new();
    for (m, d) in moves.iter().filter(|(m, _)| m.every.is_none()) {
        let long = if m.hold > 0.0 { m.hold } else { m.time.max(1.0 / rate) };
        let uses = if m.hold > 0.0 {
            // Held for as long as the mana lasts that spells left over.
            let left = max_mana + regen * TICKS as f64 - spent;
            (left / (m.mana * max_mana * 60.0).max(1e-9)).clamp(0.0, 1.0).min(time) / long
        } else if let Some(rate) = m.rate {
            rate.min(if m.extra { rate } else { time / long })
        } else {
            (1.0 / (m.cooldown + long)).min(time / long)
        } * m.holds;
        if !m.extra && *d <= landed * rate * long {
            weaker.push(m.name.as_str());
        } else if uses > 0.0 && *d > 0.0 {
            time -= if m.extra { 0.0 } else { uses * long };
            uses_of.push((m, *d, uses));
        }
    }
    // Button combos: one a second at most (assumed), and each takes the place of a swing.
    let mut combos: Vec<(&Active, f64)> = s
        .effects
        .iter()
        .filter(|e| e.active && e.kind == "cast" && e.on == "input" && e.cooldown > 0.0)
        .filter_map(|e| Some((e, k.triggered(e)?.1)))
        .collect();
    combos.sort_by(|a, b| b.1.total_cmp(&a.1));
    let mut room = f64::min(1.0, rate) * time;
    let mut combo_rates = Vec::new();
    for (e, d) in combos {
        let uses = (1.0 / e.cooldown).min(room);
        if uses > 0.0 && d > landed {
            room -= uses;
            combo_rates.push((e, d, uses));
        }
    }
    let mut weapon_hits = (rate * time - combo_rates.iter().map(|(_, _, uses)| uses).sum::<f64>()).max(0.0);
    let attacks = weapon_hits;
    for (m, d) in moves {
        let Some(every) = m.every else { continue };
        let uses = attacks / every * m.holds;
        if !m.extra && d <= landed {
            weaker.push(m.name.as_str());
        } else if uses > 0.0 {
            weapon_hits = (weapon_hits - if m.extra { 0.0 } else { uses }).max(0.0);
            uses_of.push((m, d, uses));
        }
    }
    let all_hits = weapon_hits + uses_of.iter().filter(|(m, ..)| m.spell.is_empty()).map(|(m, _, uses)| uses * m.hits).sum::<f64>();
    let swings = landed * weapon_hits;
    let detail = format!("{} damage, {} hits per second, {}% of the time", short(hit), short(rate), (share * 100.0).round());
    add(name.clone(), swings, swings * swing_all, detail);
    for (m, d, uses) in &uses_of {
        let (d, times) = if m.hold > 0.0 { (d * 1.0, "hits") } else { (*d, "times") };
        add(m.name.clone(), d * uses, d * uses, format!("{} damage, {} {times} per minute", short(d), short(uses * 60.0)));
    }
    for p in &c.pets {
        if b.stacks.get(&format!("{PET}{}", p.name)).is_some_and(|n| *n > 0.0) {
            let (bite, speed) = (k.bites(p.damage * k.v("Pet attack damage multiplier") * k.v("Summon attack damage multiplier")), k.v("Summoned pet attack speed"));
            add(p.name.clone(), bite * speed, bite * speed, format!("{} damage, {} attacks per minute", short(bite), short(speed * 60.0)));
        }
    }
    let lasting = k.v("Damage over time");
    let mut burning = if share > 0.0 { burn } else { 0.0 };
    for t in &s.ticks {
        let b = &c.buffs[&t.id];
        burning = burning.max(b.burn * t.stacks.min(1.0));
        let dot = b.dot * t.stacks * lasting;
        add(t.from.clone(), dot, dot, format!("{} stacks on average", short(t.stacks)));
        if b.burst > 0.0 {
            let (each, times) = (k.lands(b.burst * k.school(&b.school), 1.0), t.added / b.every);
            add(t.from.clone(), each * times, each * times, format!("{} damage, {} explosions per minute", short(each), short(times * 60.0)));
        }
    }
    let burning = burning * lasting;
    add("Burning".into(), burning, burning, "1 damage per second while the target burns".into());
    let mut spell_hits = 0.0;
    for (n, line) in r.spells.iter_mut().enumerate() {
        line.dps = spell_damage[n] / minute;
        spell_hits += f64::from(line.casts) * hits_per_cast[n] / minute;
        let beam = beam_share(&line.id).is_some();
        let detail = if c.helpers.contains_key(&line.id) {
            format!("{} damage from all helpers together, {} times per minute", short(line.hit), short(line.hits))
        } else if beam {
            format!("{} damage per second while it lasts", short(line.hit * 20.0))
        } else {
            format!("{} damage, {} casts per minute", short(line.cast), line.casts)
        };
        add(line.name.clone(), line.dps, line.dps * if beam { count } else { 1.0 }, detail);
    }
    for (e, d, uses) in &combo_rates {
        let detail = format!("{} damage, {} times per minute", short(*d), short(uses * 60.0));
        add(format!("{} ({})", spell_name(&e.spell), e.from), d * uses, d * uses, detail);
    }
    let minute_casts = r.spells.iter().map(|s| f64::from(s.casts)).sum::<f64>();
    // Casts and damage per cast of the strongest spell without a cast time.
    let instant = r.spells.iter().zip(&spell_damage).filter(|(line, _)| line.casts > 0 && instants.contains(&line.id));
    let instant = instant.map(|(line, all)| (f64::from(line.casts), all / f64::from(line.casts))).max_by(|a, b| a.1.total_cmp(&b.1)).unwrap_or_default();
    let mut rates = Rates {
        weapon_hits: all_hits,
        melee: w.kind == "melee",
        spell_hits,
        casts: minute_casts / minute,
        instants: instant.0 / minute,
        crits: all_hits * chance.min(1.0),
        up: s.up.clone(),
        stacks: s.averages.clone(),
        ..Default::default()
    };
    let auto = rates.clone();
    let mut note = |id: &str, casts: f64, hits: f64| {
        let school = c.spell(id).map(|s| format!("school:{}", s.school.to_lowercase()));
        for key in std::iter::once(id.to_string()).chain(school) {
            let all = rates.spells.entry(key).or_default();
            *all = (all.0 + casts, all.1 + casts * hits);
        }
    };
    for (n, line) in r.spells.iter().enumerate() {
        note(&line.id, f64::from(line.casts) / minute, hits_per_cast[n]);
    }
    let mut of_skill = |e: &Active, casts: f64, hits: f64| {
        if !e.spell.is_empty() {
            note(&e.spell, casts, hits);
        }
        if !e.chained {
            let all = rates.skills.entry(e.from.clone()).or_default();
            *all = (all.0 + casts, all.1 + casts * hits);
        }
    };
    for (e, _, uses) in &combo_rates {
        of_skill(e, *uses, k.triggered(e).map_or(1.0, |(hits, _)| hits));
    }
    let all_spells = spell_damage.iter().sum::<f64>() / minute;
    let per = |all: f64, times: f64| if times > 0.0 { all / times } else { 0.0 };
    for e in s.effects.iter().filter(|e| e.active && ["cast", "strike", "echo"].contains(&e.kind.as_str())) {
        let hit = if e.kind == "cast" { k.triggered(e) } else { None };
        if e.on == "input" && hit.is_some() && e.rate.is_none() {
            continue; // counted above
        }
        let repeated = e.on.strip_prefix("technique:").map(|name| uses_of.iter().find(|(m, ..)| m.name == name).map_or((0.0, 0.0), |(_, d, uses)| (*d, *uses)));
        let per_second = e.rate.or(repeated.map(|r| r.1)).or(auto.of(&e.on)).unwrap_or(0.0) * e.v.min(1.0);
        if per_second <= 0.0 {
            continue;
        }
        // Your own casts come evenly, so one that is slower than the cooldown never waits for it.
        let times = if e.on == "instant" { (1.0 / e.cooldown.max(1e-9)).min(per_second) } else { 1.0 / (e.cooldown + 1.0 / per_second) };
        let (name, damage) = match e.kind.as_str() {
            "cast" => (spell_name(&e.spell), hit.map(|(_, d)| d)),
            // A strike repeats a swing, an echo what set it off.
            "strike" => ("Strike".to_string(), Some(landed * e.share)),
            _ if repeated.is_some() => ("Echo".to_string(), repeated.map(|r| r.0 * e.share)),
            _ => ("Echo".to_string(), Some(e.share * match e.on.as_str() {
                "cast" => per(all_spells, minute_casts / minute),
                "instant" => instant.1,
                "spell_hit" => per(all_spells, spell_hits),
                "crit" => landed / crit * k.v("Critical damage"),
                "hit" => per(swings + all_spells, weapon_hits + spell_hits),
                _ => landed,
            })),
        };
        of_skill(e, times, hit.map_or(1.0, |(hits, _)| hits));
        match damage {
            Some(d) => {
                let detail = format!("{} damage, {} times per minute", short(d), short(times * 60.0));
                add(format!("{name} ({})", e.from), d * times, d * times, detail);
            }
            None if c.spell(&e.spell).is_some_and(|s| s.kind == "none") => {}
            None => r.uncounted.push(format!("{}: extra {name}", e.from)),
        }
    }
    let direct: f64 = swings + spell_damage.iter().sum::<f64>() / minute;
    r.dps = parts.iter().map(|(p, _)| p.dps).sum();
    r.total = parts.iter().map(|(_, all)| all).sum();
    let steady = r.dps - direct;
    let swing_rate = if share > 0.0 { weapon_hits / share } else { 0.0 };
    r.burst = steady + (burst + landed * swing_rate * free_burst as f64 / 20.0) / (BURST as f64 / 20.0);
    r.parts = parts.into_iter().map(|(p, _)| Portion { share: p.dps / r.dps, ..p }).collect();
    r.parts.sort_by(|a, b| b.dps.total_cmp(&a.dps));
    r.weapon = WeaponLine { name, kind: w.kind.into(), hit, rate, crit_chance: chance, crit_damage: k.v("Critical damage") };
    r.notes = notes(b, &w, &r, s);
    if !weaker.is_empty() {
        weaker.dedup();
        r.notes.push(format!("Plain attacks deal more than these techniques, so they are not used: {}.", weaker.join(", ")));
    }
    (r, rates)
}

/// A number the way a player would write it: 7.5, 312, 12.3k, 1.2M.
pub fn short(v: f64) -> String {
    let trim = |s: String| s.strip_suffix(".0").map(str::to_string).unwrap_or(s);
    match v.abs() {
        a if a >= 999_950.0 => trim(format!("{:.1}", v / 1e6)) + "M",
        a if a >= 9_999.5 => trim(format!("{:.1}", v / 1e3)) + "k",
        a if a >= 99.95 => format!("{v:.0}"),
        _ => trim(format!("{v:.1}")),
    }
}

fn notes(b: &Build, w: &Weapon, r: &Report, s: &Sheet) -> Vec<String> {
    let mut out = vec![
        "Average over one minute of steady fighting. The game was not measured; this comes from the pack's files.".to_string(),
        "Buffs and marks count with their average over the fight. What could not be read is under Not counted.".to_string(),
    ];
    out.extend(w.note.map(str::to_string));
    if b.exploits {
        out.push("Exploits are on: no limits on stacks, mana cost reduction, max mana or copies of a gem.".into());
    } else if !s.held.is_empty() {
        out.push(format!("Exploits are off, so these were held back: {}.", s.held.join(", ")));
    }
    if (w.kind == "ranged" && w.rate > 2.0) || b.spells.iter().any(|s| s.hits > 2.0) {
        out.push("Every shot and spell hit counts in full. The game may ignore part of the hits that land within half a second of each other.".into());
    }
    if r.spells.iter().any(|s| beam_share(&s.id).is_none()) {
        out.push("Spells: every hit of a cast lands, as many as the spell's code says. Lower the hits of a spell that often misses.".into());
    }
    if r.parts.iter().any(|p| p.name.contains("Excalibur") || p.name.contains("Caliburn") || p.name.contains("Forlorn")) {
        out.push("Runic Blade combos: one per second at most is an assumption, and each replaces a swing.".into());
    }
    if w.kind == "melee" && s.moves.iter().any(|m| m.shots > 0.0) {
        out.push("This weapon can also be thrown, but is counted as swung. Switch on Throwing instead of swinging to compare.".into());
    }
    if s.stacks.iter().any(|s| s.name == "Timed hits per chain") {
        out.push("Timed chains: five good hits in a row, each halfway through the timing bar, is an assumption. Change the number to match how you play.".into());
    }
    if s.effects.iter().any(|e| e.active && e.parts.iter().any(|p| p.ends_with(" swing"))) {
        out.push("Skills for the first or final swing of a combo: every third swing is an assumption.".into());
    }
    if b.spells.iter().any(|s| Catalog::get().helpers.contains_key(&s.id)) || b.stacks.keys().any(|s| s.starts_with(PET)) {
        out.push("Helpers and pets: one attack per second at their basic damage. Their special attacks and own spells are not counted.".into());
    }
    if b.target.count > 1 {
        out.push("Groups: a swing hits up to 5 targets for less damage each, and beams go through everyone. Other attacks count one target.".into());
    }
    out
}

fn situations(k: &Calc) -> Vec<Situation> {
    let mut out: Vec<Situation> = Vec::new();
    let from_enchants = k.enchant_effects().map(|(e, f)| (f.when.as_str(), spell_name(&e.id)));
    let from_moves = k.s.moves.iter().flat_map(|m| m.parts.iter().map(|p| (p.as_str(), m.name.clone())));
    let from_effects = k.s.effects.iter().flat_map(|e| e.parts.iter().map(|p| (p.as_str(), e.from.clone())));
    for (when, from) in from_enchants.chain(from_effects).chain(from_moves).filter(|(w, _)| !w.is_empty()) {
        // "Not: just parried" is the other side of the switch "Just parried".
        let name = when.strip_prefix("Not: ").map_or(when.to_string(), |w| {
            let mut c = w.chars();
            c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
        });
        match out.iter_mut().find(|s| s.name.to_lowercase() == name.to_lowercase()) {
            Some(s) if !s.from.contains(&from) => s.from.push(from),
            Some(_) => {}
            None => out.push(Situation {
                on: k.b.switches.iter().any(|s| s.to_lowercase() == name.to_lowercase()),
                from: vec![from],
                name,
            }),
        }
    }
    out
}

/// Stats that are shares of one, shown as a change in percent.
fn is_factor(attr: &str) -> bool {
    BASES.iter().any(|(a, b)| *a == attr && *b == 1.0 && *a != "Attack damage") || attr.ends_with(" spell power")
}

/// Stats whose plain numbers are shares: 0.25 means 25%.
fn is_share(attr: &str) -> bool {
    const SHARES: [&str; 14] = [
        "Life steal", "Overheal", "Mana cost reduction", "Armor shred", "Prot shred", "Spell resist", "Critical damage", "Spell crit damage",
        "One handed attack reach", "Two handed attack reach", "Class ability cooldown reduction", "Horse ground speed bonus",
        "Parkour climbing speed", "Parkour grapple pull speed",
    ];
    attr.contains("chance") || attr.ends_with("resistance") || SHARES.contains(&attr)
}

fn percent(v: f64) -> String {
    format!("{}%", (v * 1000.0).round() / 10.0)
}

/// `+24%`, `+3` or `x1.1`.
pub fn written(attr: &str, op: Op, v: f64) -> String {
    let sign = if v >= 0.0 { "+" } else { "" };
    match op {
        Op::Add if is_share(attr) || is_factor(attr) => format!("{sign}{}", percent(v)),
        Op::Add => format!("{sign}{}", (v * 100.0).round() / 100.0),
        Op::Base => format!("{sign}{}", percent(v)),
        Op::Total => format!("x{}", ((1.0 + v) * 1000.0).round() / 1000.0),
    }
}

fn stats(s: &Sheet) -> Vec<Stat> {
    const ALWAYS: [&str; 9] =
        ["Attack damage", "Attack speed", "Critical chance", "Critical damage", "Spell power", "Max health", "Armor", "Max mana", "Cooldown reduction"];
    let mut names: Vec<&str> = ALWAYS.to_vec();
    let mut rest: Vec<&str> = s.lines.iter().map(|l| l.bonus.attr.as_str()).filter(|a| !ALWAYS.contains(a)).collect();
    rest.sort_unstable();
    rest.dedup();
    names.extend(rest);
    names
        .into_iter()
        .map(|name| {
            let value = s.value(name);
            let shares: f64 = s.lines.iter().filter(|l| l.bonus.attr == name && l.bonus.op == Op::Base).map(|l| l.bonus.v).sum();
            let text = match name {
                // Its start is not known, only what the build adds to it.
                _ if value == 0.0 && shares != 0.0 => format!("{}{}", if shares > 0.0 { "+" } else { "" }, percent(shares)),
                _ if is_factor(name) => format!("{}{}", if value >= 1.0 { "+" } else { "" }, percent(value - 1.0)),
                _ if is_share(name) => percent(value),
                _ => short(value),
            };
            let source = |l: &Line| Source { from: l.from.clone(), text: written(name, l.bonus.op, l.bonus.v) };
            Stat { value, text, sources: s.lines.iter().filter(|l| l.bonus.attr == name).map(source).collect(), name: name.into() }
        })
        .collect()
}

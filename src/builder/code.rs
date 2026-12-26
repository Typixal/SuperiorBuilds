//! Turns a build into a short code and back: `SB1-` and base64url.
//!
//! Ids are stored as hashes, so codes stay short and still work after items are added.
use super::catalog::*;
use super::model::*;
use std::collections::HashMap;
use std::sync::OnceLock;

const PREFIX: &str = "SB";
const VERSION: u8 = 1;
const RARITIES: [&str; 6] = ["common", "uncommon", "rare", "epic", "mythic", "ancient"];
const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const DAMAGED: &str = "This build code is damaged. Copy the whole code and try again.";
/// Long notes stay in the app, or the code would not fit in a Discord message.
const NOTES: usize = 300;
const NAME: usize = 80;

#[derive(Debug, Clone, PartialEq)]
pub struct Decoded {
    pub build: Build,
    /// Things this version does not know, by place.
    pub skipped: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
enum Kind {
    Item,
    Class,
    Skill,
    Pick,
    Part,
    Material,
    Affix,
    Gem,
    Enchant,
    Slot,
    Spell,
    Passive,
    Small,
    Elixir,
}

/// FNV-1a. Fixed forever, since old codes depend on it.
fn hash(bytes: &[u8]) -> u32 {
    let h = bytes.iter().fold(0x811c_9dc5u32, |h, b| (h ^ u32::from(*b)).wrapping_mul(0x0100_0193));
    h.max(1) // 0 means "nothing"
}

fn ids(c: &Catalog) -> Vec<(Kind, String)> {
    let mut out = Vec::new();
    let mut add = |k: Kind, id: &str| {
        let e = (k, id.to_string());
        if !out.contains(&e) || k == Kind::Item {
            out.push(e);
        }
    };
    c.items.iter().for_each(|i| add(Kind::Item, &i.id));
    let slots = c.items.iter().flat_map(|i| &i.slots).chain(c.default_slots.keys());
    slots.for_each(|s| add(Kind::Slot, s));
    for k in &c.classes {
        add(Kind::Class, &k.id);
        for s in &k.skills {
            add(Kind::Skill, &s.name);
            let options = s.options();
            let names = s.perks.iter().map(|p| &p.name).chain(options.iter().flat_map(|(_, n)| n));
            names.for_each(|n| add(Kind::Pick, &format!("{}|{n}", s.name)));
        }
    }
    c.parts.keys().for_each(|p| add(Kind::Part, p));
    c.materials.iter().for_each(|m| add(Kind::Material, &m.id));
    c.affixes.iter().for_each(|a| add(Kind::Affix, &a.id));
    c.gems.iter().for_each(|g| add(Kind::Gem, &g.id));
    c.enchants.iter().for_each(|e| add(Kind::Enchant, &e.id));
    c.spells.iter().for_each(|s| add(Kind::Spell, &s.id));
    c.passives.iter().for_each(|p| add(Kind::Passive, &p.code));
    c.small.iter().for_each(|s| add(Kind::Small, &s.id));
    c.elixirs.iter().for_each(|e| add(Kind::Elixir, &e.id));
    out
}

fn table(c: &Catalog) -> &'static HashMap<(Kind, u32), String> {
    static TABLE: OnceLock<HashMap<(Kind, u32), String>> = OnceLock::new();
    TABLE.get_or_init(|| ids(c).into_iter().map(|(k, id)| ((k, hash(id.as_bytes())), id)).collect())
}

/// Ids of one kind that share a hash. Must stay empty; a test checks it.
pub fn collisions(c: &Catalog) -> Vec<String> {
    let mut seen: HashMap<(Kind, u32), String> = HashMap::new();
    ids(c)
        .into_iter()
        .filter_map(|(k, id)| seen.insert((k, hash(id.as_bytes())), id.clone()).filter(|old| *old != id).map(|old| format!("{old} = {id}")))
        .collect()
}

#[derive(Default)]
struct Writer(Vec<u8>);

impl Writer {
    fn number(&mut self, mut n: u64) {
        while n >= 0x80 {
            self.0.push(n as u8 | 0x80);
            n >>= 7;
        }
        self.0.push(n as u8);
    }
    /// Short for numbers with at most two decimals, exact for all others.
    fn real(&mut self, v: f64) {
        let hundredths = (v * 100.0).round();
        if hundredths.abs() < 1e12 && hundredths / 100.0 == v {
            let n = hundredths as i64;
            self.number((((n << 1) ^ (n >> 63)) as u64) << 1);
        } else {
            self.number(1);
            self.0.extend(v.to_le_bytes());
        }
    }
    fn text(&mut self, s: &str, max: usize) {
        let s: String = s.chars().take(max).collect();
        self.number(s.len() as u64);
        self.0.extend(s.as_bytes());
    }
    fn id(&mut self, id: &str) {
        let h = if id.is_empty() { 0 } else { hash(id.as_bytes()) };
        self.0.extend(h.to_le_bytes());
    }
    fn part(&mut self, p: &Part) {
        self.id(&p.id);
        self.id(&p.material);
        self.number(p.slots.len() as u64);
        for (key, child) in &p.slots {
            self.text(key, 40);
            self.part(child);
        }
    }
    fn upgrades(&mut self, list: &[Upgrade]) {
        self.number(list.len() as u64);
        for u in list {
            self.id(&u.id);
            self.number(RARITIES.iter().position(|r| *r == u.rarity).unwrap_or(0) as u64);
        }
    }
    fn gear(&mut self, g: &Gear) {
        // Most places have at most an item, so the rest is written only when there is any.
        let more = g.parts.is_some() || !g.affixes.is_empty() || !g.gems.is_empty() || !g.enchants.is_empty();
        self.number(u64::from(!g.item.is_empty()) | u64::from(more) << 1 | u64::from(g.parts.is_some()) << 2);
        if !g.item.is_empty() {
            self.id(&g.item);
        }
        if let Some(p) = &g.parts {
            self.part(p);
        }
        if more {
            self.upgrades(&g.affixes);
            self.upgrades(&g.gems);
            self.number(g.enchants.len() as u64);
            for e in &g.enchants {
                self.id(&e.id);
                self.number(e.level.into());
            }
        }
    }
}

pub fn encode(b: &Build) -> String {
    let mut w = Writer::default();
    w.text(&b.name, NAME);
    w.text(&b.notes, NOTES);
    w.number(b.classes.len() as u64);
    for c in &b.classes {
        w.id(&c.id);
        w.number(c.skills.len() as u64);
        for (s, rank) in &c.skills {
            w.id(s);
            w.number((*rank).into());
        }
        w.number(c.picks.len() as u64);
        c.picks.iter().for_each(|p| w.id(p));
        w.number(c.mastery.len() as u64);
        c.mastery.iter().for_each(|m| w.number((*m).into()));
    }
    w.gear(&b.weapon);
    w.gear(&b.offhand);
    b.armor.iter().for_each(|g| w.gear(g));
    w.number(b.curios.len() as u64);
    for c in &b.curios {
        w.id(&c.slot);
        w.gear(&c.gear);
    }
    w.number(b.spells.len() as u64);
    for s in &b.spells {
        w.id(&s.id);
        w.number(s.level.into());
        w.real(s.hits);
    }
    w.number(b.passives.len() as u64);
    for p in &b.passives {
        w.id(&p.code);
        w.number(p.choice as u64);
    }
    w.number(b.small.len() as u64);
    for (id, n) in &b.small {
        w.id(id);
        w.number((*n).into());
    }
    w.number(b.elixirs.len() as u64);
    b.elixirs.iter().for_each(|e| w.id(e));
    w.number(b.extra.len() as u64);
    for e in &b.extra {
        w.text(&e.attr, 60);
        w.number(e.op as u64);
        w.real(e.v);
    }
    w.number(b.switches.len() as u64);
    b.switches.iter().for_each(|s| w.text(s, 200));
    w.number(b.stacks.len() as u64);
    for (s, v) in &b.stacks {
        w.text(s, 60);
        w.real(*v);
    }
    w.text(&b.target.name, 40);
    w.real(b.target.health);
    w.real(b.target.armor);
    w.number(b.target.count.into());
    w.number(b.roll as u64);
    w.number(b.exploits.into());
    let check = hash(&w.0);
    w.0.extend(check.to_le_bytes());
    format!("{PREFIX}{VERSION}-{}", to_base64(&w.0))
}

struct Reader<'a> {
    c: &'a Catalog,
    rest: &'a [u8],
    skipped: Vec<String>,
}

impl<'a> Reader<'a> {
    fn bytes(&mut self, n: usize) -> Option<&'a [u8]> {
        let (a, b) = self.rest.split_at_checked(n)?;
        self.rest = b;
        Some(a)
    }
    fn number(&mut self) -> Option<u64> {
        let mut n = 0u64;
        for shift in (0..63).step_by(7) {
            let b = self.bytes(1)?[0];
            n |= u64::from(b & 0x7f) << shift;
            if b < 0x80 {
                return Some(n);
            }
        }
        None
    }
    /// A list length. Every entry takes at least a byte, so more than that is damage.
    fn count(&mut self) -> Option<usize> {
        let n = self.number()? as usize;
        (n <= self.rest.len()).then_some(n)
    }
    fn real(&mut self) -> Option<f64> {
        let n = self.number()?;
        if n & 1 == 1 {
            let v = f64::from_le_bytes(self.bytes(8)?.try_into().ok()?);
            return v.is_finite().then_some(v);
        }
        let n = n >> 1;
        Some((((n >> 1) as i64) ^ -((n & 1) as i64)) as f64 / 100.0)
    }
    fn text(&mut self) -> Option<String> {
        let n = self.count()?;
        String::from_utf8(self.bytes(n)?.to_vec()).ok()
    }
    /// The id, or an empty text and a note when this version does not know it.
    fn id(&mut self, kind: Kind, place: &str) -> Option<String> {
        let h = u32::from_le_bytes(self.bytes(4)?.try_into().ok()?);
        if h == 0 {
            return Some(String::new());
        }
        let known = table(self.c).get(&(kind, h)).cloned();
        if known.is_none() {
            self.skipped.push(format!("{place}: {} this version does not know", format!("{kind:?}").to_lowercase()));
        }
        Some(known.unwrap_or_default())
    }
    fn part(&mut self, place: &str, depth: usize) -> Option<Part> {
        if depth > 12 {
            return None;
        }
        let mut p = Part { id: self.id(Kind::Part, place)?, material: self.id(Kind::Material, place)?, ..Default::default() };
        for _ in 0..self.count()? {
            let key = self.text()?;
            let child = self.part(place, depth + 1)?;
            if !child.id.is_empty() {
                p.slots.insert(key, child);
            }
        }
        Some(p)
    }
    fn upgrades(&mut self, kind: Kind, place: &str) -> Option<Vec<Upgrade>> {
        let mut out = Vec::new();
        for _ in 0..self.count()? {
            let id = self.id(kind, place)?;
            let rarity = RARITIES.get(self.number()? as usize)?.to_string();
            if !id.is_empty() {
                out.push(Upgrade { id, rarity });
            }
        }
        Some(out)
    }
    fn gear(&mut self, place: &str) -> Option<Gear> {
        let flags = self.number()?;
        let mut g = Gear::default();
        if flags & 1 != 0 {
            g.item = self.id(Kind::Item, place)?;
        }
        if flags & 4 != 0 {
            g.parts = Some(self.part(place, 0)?).filter(|p| !p.id.is_empty());
        }
        if flags & 2 != 0 {
            g.affixes = self.upgrades(Kind::Affix, place)?;
            g.gems = self.upgrades(Kind::Gem, place)?;
            for _ in 0..self.count()? {
                let id = self.id(Kind::Enchant, place)?;
                let level = u8::try_from(self.number()?).ok()?;
                if !id.is_empty() {
                    g.enchants.push(Enchant { id, level });
                }
            }
        }
        Some(g)
    }

    fn build(&mut self) -> Option<Build> {
        let small = |n: u64| u8::try_from(n).ok();
        let mut b = Build { name: self.text()?, notes: self.text()?, curios: Vec::new(), ..Build::new() };
        for _ in 0..self.count()? {
            let mut p = ClassPick { id: self.id(Kind::Class, "Classes")?, ..Default::default() };
            for _ in 0..self.count()? {
                let (skill, rank) = (self.id(Kind::Skill, "Skills")?, small(self.number()?)?);
                if !skill.is_empty() {
                    p.skills.insert(skill, rank);
                }
            }
            for _ in 0..self.count()? {
                let pick = self.id(Kind::Pick, "Skill choices")?;
                if !pick.is_empty() {
                    p.picks.insert(pick);
                }
            }
            for _ in 0..self.count()? {
                p.mastery.push(small(self.number()?)?);
            }
            if !p.id.is_empty() {
                b.classes.push(p);
            }
        }
        b.weapon = self.gear("Weapon")?;
        b.offhand = self.gear("Offhand")?;
        for (n, place) in ARMOR.iter().enumerate() {
            b.armor[n] = self.gear(place)?;
        }
        for _ in 0..self.count()? {
            let slot = self.id(Kind::Slot, "Curio slots")?;
            let gear = self.gear(&self.c.slot_name(&slot))?;
            if !slot.is_empty() {
                b.curios.push(Curio { slot, gear });
            }
        }
        for _ in 0..self.count()? {
            let s = SpellPick { id: self.id(Kind::Spell, "Spells")?, level: small(self.number()?)?, hits: self.real()? };
            if !s.id.is_empty() {
                b.spells.push(s);
            }
        }
        for _ in 0..self.count()? {
            let p = Passive { code: self.id(Kind::Passive, "Passives")?, choice: self.number()? as usize };
            if !p.code.is_empty() {
                b.passives.push(p);
            }
        }
        for _ in 0..self.count()? {
            let (id, n) = (self.id(Kind::Small, "Small nodes")?, u32::try_from(self.number()?).ok()?);
            if !id.is_empty() {
                b.small.insert(id, n);
            }
        }
        for _ in 0..self.count()? {
            let e = self.id(Kind::Elixir, "Elixirs")?;
            if !e.is_empty() {
                b.elixirs.push(e);
            }
        }
        for _ in 0..self.count()? {
            let attr = self.text()?;
            let op = *[Op::Add, Op::Base, Op::Total].get(self.number()? as usize)?;
            b.extra.push(Bonus { attr, op, v: self.real()? });
        }
        for _ in 0..self.count()? {
            let s = self.text()?;
            b.switches.insert(s);
        }
        for _ in 0..self.count()? {
            let s = self.text()?;
            let v = self.real()?;
            b.stacks.insert(s, v);
        }
        b.target = Target { name: self.text()?, health: self.real()?, armor: self.real()?, count: u32::try_from(self.number()?).ok()? };
        b.roll = *[Roll::Low, Roll::Middle, Roll::High].get(self.number()? as usize)?;
        b.exploits = self.number()? == 1;
        self.rest.is_empty().then_some(b)
    }
}

/// Reads the first code in the text, which can be a whole pasted Discord message.
pub fn decode(c: &Catalog, text: &str) -> Result<Decoded, String> {
    let (version, rest) = find(text).ok_or("No build code found. It starts with SB1-.")?;
    if version > u32::from(VERSION) {
        return Err("This build code comes from a newer version of the app.".into());
    }
    let end = rest.find(|c: char| !(c.is_ascii_alphanumeric() || c == '-' || c == '_')).unwrap_or(rest.len());
    let bytes = from_base64(&rest[..end]).ok_or(DAMAGED)?;
    let (body, check) = bytes.split_at_checked(bytes.len().wrapping_sub(4)).ok_or(DAMAGED)?;
    if hash(body).to_le_bytes() != check {
        return Err(DAMAGED.into());
    }
    let mut r = Reader { c, rest: body, skipped: Vec::new() };
    let build = r.build().ok_or(DAMAGED)?.within_limits();
    Ok(Decoded { build, skipped: r.skipped })
}

/// The version number and what follows `SB1-`.
fn find(text: &str) -> Option<(u32, &str)> {
    text.match_indices(PREFIX).find_map(|(at, _)| {
        let (digits, rest) = text[at + PREFIX.len()..].split_once('-')?;
        (digits.len() <= 4).then_some(())?;
        Some((digits.parse().ok()?, rest))
    })
}

fn to_base64(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 4 / 3 + 3);
    for chunk in bytes.chunks(3) {
        let n = chunk.iter().fold(0u32, |n, b| n << 8 | u32::from(*b)) << (8 * (3 - chunk.len()));
        for i in 0..=chunk.len() {
            out.push(ALPHABET[(n >> (18 - 6 * i) & 63) as usize] as char);
        }
    }
    out
}

pub(crate) fn from_base64(text: &str) -> Option<Vec<u8>> {
    let mut out = Vec::with_capacity(text.len() * 3 / 4);
    for chunk in text.as_bytes().chunks(4) {
        if chunk.len() == 1 {
            return None;
        }
        let mut n = 0u32;
        for c in chunk {
            n = n << 6 | ALPHABET.iter().position(|a| a == c)? as u32;
        }
        n <<= 6 * (4 - chunk.len());
        out.extend(&n.to_be_bytes()[1..chunk.len()]);
    }
    Some(out)
}

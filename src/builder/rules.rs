//! Points out what the pack would not allow. Nothing here ever stops a build.
use super::catalog::*;
use super::model::*;
use super::stats::*;
use crate::text::fold;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct Warning {
    /// The part of the build it is about: `Classes`, `Weapon`, `Ring` and so on.
    pub place: String,
    pub text: String,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
pub struct Cost {
    /// Class points for skill ranks.
    pub skills: u32,
    /// Class points for unlocking the classes.
    pub classes: u32,
    pub total: u32,
    /// Power needed to hold this many classes.
    pub power: u32,
    /// Passive points for the chosen keystones and notables, without the path to them.
    pub passives: u32,
}

const RANK_COST: [u32; 5] = [1, 2, 3, 3, 3];
const POWER: [u32; 8] = [0, 1, 3, 5, 7, 8, 9, 10];
/// Only one of these can be on a weapon.
const ONE_OF: [&str; 3] = ["minecraft:sharpness", "minecraft:smite", "minecraft:bane_of_arthropods"];

pub fn cost(b: &Build) -> Cost {
    let ranks = b.classes.iter().flat_map(|c| c.skills.values());
    let skills = ranks.map(|r| RANK_COST[..usize::from(*r).min(5)].iter().sum::<u32>()).sum();
    let classes = (0..b.classes.len()).map(|n| [0, 5].get(n).copied().unwrap_or(10)).sum();
    let nodes = b.passives.iter().filter_map(|p| Catalog::get().node(&p.code));
    Cost {
        skills,
        classes,
        total: skills + classes,
        power: b.classes.len().checked_sub(1).map_or(0, |n| POWER[n.min(7)]),
        passives: nodes.map(|n| n.points).sum(),
    }
}

pub fn warnings(c: &Catalog, b: &Build) -> Vec<Warning> {
    let mut out = Vec::new();
    let mut warn = |place: &str, text: String| out.push(Warning { place: place.into(), text });

    if b.classes.len() > POWER.len() {
        warn("Classes", format!("{} classes is more than the {} you can unlock.", b.classes.len(), POWER.len()));
    }
    for (n, pick) in b.classes.iter().enumerate() {
        let Some(class) = c.class(&pick.id) else { continue };
        if b.classes[..n].iter().any(|o| o.id == pick.id) {
            warn("Classes", format!("{} is in the build twice.", class.name));
        }
        if !class.lock.is_empty() {
            warn("Classes", format!("{} is not open to everyone ({}).", class.name, class.lock.to_lowercase()));
        }
        for (name, rank) in pick.skills.iter().filter(|(_, r)| **r > 0) {
            let Some(s) = class.skills.iter().find(|s| &s.name == name) else { continue };
            if !s.requires.is_empty() && pick.skills.get(&s.requires).is_none_or(|r| *r == 0) {
                warn("Classes", format!("{name} needs {} first.", s.requires));
            }
            for (at, names) in s.options().into_iter().filter(|(at, _)| at <= rank) {
                if !names.iter().any(|n| pick.picks.iter().any(|p| fold(p) == fold(&format!("{name}|{n}")))) {
                    warn("Classes", format!("{name}: pick {} (rank {at}).", names.join(" or ")));
                }
            }
        }
    }

    if !b.weapon.is_empty() && !b.offhand.is_empty() {
        let two = super::dps::two_handed(c, &b.weapon) && !super::dps::one_handed_ranged(c, &b.weapon);
        let grip = b.passives.iter().any(|p| p.code == "TITANS_GRIP") && !c.item(&b.offhand.item).is_some_and(|i| i.category == "Shield");
        if two && !grip {
            warn("Offhand", format!("{} takes two hands, so the offhand does nothing.", gear_name(c, &b.weapon)));
        }
    }
    for (n, g) in b.armor.iter().enumerate() {
        if let Some(i) = c.item(&g.item).filter(|i| i.kind != ARMOR[n]) {
            warn(ARMOR[n], format!("{} is not a {}.", i.name, ARMOR[n]));
        }
    }

    let mut seen: Vec<&str> = Vec::new();
    for k in &b.curios {
        let place = c.slot_name(&k.slot);
        if let Some(i) = c.item(&k.gear.item).filter(|i| !i.slots.contains(&k.slot)) {
            warn(&place, format!("{} does not go in a {place} slot.", i.name));
        }
        if seen.contains(&k.slot.as_str()) {
            continue;
        }
        seen.push(&k.slot);
        let have = b.curios.iter().filter(|o| o.slot == k.slot).count();
        let given = c.default_slots.get(&k.slot).copied().unwrap_or(0) as usize;
        if given == 0 && have == 1 && ["spellstone", "scroll"].contains(&k.slot.as_str()) {
            warn(&place, format!("You unlock the {place} slot when you first get one of these items."));
        } else if have > given {
            let (extra, s) = (have - given, if have - given == 1 { "slot" } else { "slots" });
            warn(&place, format!("{extra} {place} {s} more than the pack gives."));
        }
    }

    for (place, g) in b.gear() {
        upgrades(c, &place, g, &mut warn);
    }
    for (n, p) in b.passives.iter().enumerate() {
        let Some(node) = c.node(&p.code) else { continue };
        for o in b.passives[..n].iter().filter_map(|o| c.node(&o.code)) {
            if o.code == node.code {
                warn("Passives", format!("{} is in the build twice.", node.name));
            } else if node.conflicts.contains(&o.code) || o.conflicts.contains(&node.code) {
                warn("Passives", format!("{} and {} cannot be taken together.", o.name, node.name));
            }
        }
    }
    let kept: f64 = c.pets.iter().filter(|p| b.stacks.get(&format!("{PET}{}", p.name)).is_some_and(|n| *n > 0.0)).map(|p| p.spirit).sum();
    if kept > 0.0 {
        let spirit = Sheet::of(c, b).value("Spirit");
        if kept > spirit {
            warn("Pets", format!("They take {kept} Spirit, and you have {}.", spirit.round()));
        }
    }
    for s in &b.spells {
        if let Some(k) = c.spell(&s.id).filter(|k| k.max > 0 && s.level > k.max) {
            warn("Spells", format!("{} only goes up to level {} without rings that raise it.", k.name, k.max));
        }
    }
    out
}

fn upgrades(c: &Catalog, place: &str, g: &Gear, warn: &mut impl FnMut(&str, String)) {
    if g.is_empty() {
        return;
    }
    let (name, kinds) = (gear_name(c, g), gear_kinds(c, place, g));
    let fits = |list: &[String]| list.is_empty() || list.iter().any(|f| kinds.contains(&f.as_str()));
    for (n, a) in g.affixes.iter().enumerate() {
        let Some(k) = c.affixes.iter().find(|k| k.id == a.id) else { continue };
        if !fits(&k.fits) {
            warn(place, format!("{} does not go on {name}.", k.name));
        } else if !k.values.contains_key(&a.rarity) {
            warn(place, format!("{} does not come in {}.", k.name, a.rarity));
        }
        if g.affixes[..n].iter().any(|o| o.id == a.id) {
            warn(place, format!("{name} has {} twice.", k.name));
        } else if let Some(o) = g.affixes[..n].iter().find_map(|o| c.affixes.iter().find(|q| q.id == o.id && q.attr == k.attr && q.op == k.op)) {
            warn(place, format!("{} and {} raise the same stat the same way, so one item cannot roll both.", o.name, k.name));
        }
    }
    if g.gems.len() > 6 {
        warn(place, format!("{name} has {} gems. Six sockets is the most an item can have.", g.gems.len()));
    }
    for (n, a) in g.gems.iter().enumerate() {
        let Some(k) = c.gems.iter().find(|k| k.id == a.id) else { continue };
        if !k.bonuses.iter().any(|r| fits(&r.fits)) {
            warn(place, format!("{} does not go in {name}.", k.name));
        }
        if k.unique && g.gems[..n].iter().any(|o| o.id == a.id) {
            warn(place, format!("Only one {} fits in an item.", k.name));
        }
    }
    let name_of = |id: &str| c.enchants.iter().find(|k| k.id == id).map_or(id.to_string(), |k| k.name.clone());
    for e in &g.enchants {
        if let Some(k) = c.enchants.iter().find(|k| k.id == e.id && e.level > k.max) {
            warn(place, format!("{} only goes up to {}.", k.name, k.max));
        }
    }
    let same: Vec<String> = g.enchants.iter().filter(|e| ONE_OF.contains(&e.id.as_str())).map(|e| name_of(&e.id)).collect();
    if same.len() > 1 {
        warn(place, format!("{} cannot be on the same weapon.", same.join(" and ")));
    }
    if let Some(whole) = &g.parts {
        parts(c, place, whole, &weapon_name(c, whole), warn);
    }
}

fn parts(c: &Catalog, place: &str, p: &Part, weapon: &str, warn: &mut impl FnMut(&str, String)) {
    let Some(kind) = c.parts.get(&p.id) else { return };
    let m = c.material(&p.material);
    if let Some(m) = m.filter(|m| !kind.materials.is_empty() && !m.groups.iter().any(|g| kind.materials.contains(g)) && !kind.materials.contains(&m.id)) {
        warn(place, format!("{} ({weapon}) cannot be made of {}.", kind.name, m.name));
    }
    for (key, child) in &p.slots {
        let slot = kind.slots.iter().find(|s| &s.key == key);
        if !slot.is_some_and(|s| s.fits.contains(&child.id)) {
            let name = c.parts.get(&child.id).map_or(child.id.as_str(), |k| &k.name);
            warn(place, format!("{name} does not fit on {}.", kind.name));
        }
        parts(c, place, child, weapon, warn);
    }
}

//! Writes a build as a Discord message.
use super::analysis::Analysis;
use super::catalog::*;
use super::code::encode;
use super::dps::{short, Report};
use super::model::*;
use super::rules::cost;
use super::stats::gear_name;

/// Discord allows 2,000 characters; a little room is left for its own counting of emoji.
const LIMIT: usize = 1950;

/// Text that Discord shows as it is, without formatting, links or pings.
fn plain(s: &str) -> String {
    let mut out = String::new();
    for c in s.chars() {
        match c {
            '*' | '_' | '`' | '~' | '|' | '>' | '#' | '[' | ']' | '\\' => {
                out.push('\\');
                out.push(c);
            }
            // A zero-width space stops @everyone and <@id> from reaching anyone.
            '@' | '<' => {
                out.push(c);
                out.push('\u{200b}');
            }
            '\n' | '\r' => out.push(' '),
            c => out.push(c),
        }
    }
    out
}

fn gear_line(c: &Catalog, g: &Gear) -> String {
    let mut extra = Vec::new();
    let find = |list: &[Upgrade], name: &dyn Fn(&str) -> Option<String>| -> Vec<String> {
        list.iter().filter_map(|u| Some(format!("{} ({})", name(&u.id)?, u.rarity))).collect()
    };
    extra.extend(find(&g.affixes, &|id| c.affixes.iter().find(|a| a.id == id).map(|a| a.name.clone())));
    extra.extend(find(&g.gems, &|id| c.gems.iter().find(|a| a.id == id).map(|a| a.name.clone())));
    extra.extend(g.enchants.iter().filter_map(|e| Some(format!("{} {}", c.enchants.iter().find(|k| k.id == e.id)?.name, e.level))));
    let name = plain(&gear_name(c, g));
    if extra.is_empty() {
        name
    } else {
        format!("{name} with {}", plain(&extra.join(", ")))
    }
}

/// `Katana Blade (Diamond), Balanced Handle (Iron)`
fn parts_line(c: &Catalog, p: &Part) -> String {
    let one = |p: &&Part| {
        let name = c.parts.get(&p.id).map_or(p.id.clone(), |k| k.name.clone());
        c.material(&p.material).map_or(name.clone(), |m| format!("{name} ({})", m.name.trim()))
    };
    plain(&p.all().iter().map(one).collect::<Vec<_>>().join(", "))
}

/// The build as one or more messages. The import code is always whole, in the last one.
pub fn discord(c: &Catalog, b: &Build, r: &Report, a: &Analysis) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    lines.push(format!("## {}", plain(&b.name)));
    let target = &b.target;
    let mut head = format!("**{} DPS** on {} · {} burst (first 10 s)", short(r.dps), plain(&target.name), short(r.burst));
    if target.count > 1 {
        head.push_str(&format!(" · {} on the whole group", short(r.total)));
    }
    lines.push(head);
    if b.exploits {
        lines.push("**Exploits on**".into());
    }
    if !b.notes.is_empty() {
        lines.push(format!("*{}*", plain(&cut(&b.notes, 400))));
    }

    if !b.classes.is_empty() {
        lines.push(format!("**Classes** ({} class points)", cost(b).total));
        for p in &b.classes {
            let Some(class) = c.class(&p.id) else { continue };
            let skills: Vec<String> = class
                .skills
                .iter()
                .filter_map(|s| Some((s, p.skills.get(&s.name).filter(|r| **r > 0)?)))
                .map(|(s, rank)| {
                    let picks: Vec<&str> = p.picks.iter().filter_map(|x| x.split_once('|')).filter(|(n, _)| *n == s.name).map(|(_, x)| x).collect();
                    if picks.is_empty() { format!("{} {rank}", s.name) } else { format!("{} {rank} ({})", s.name, picks.join(", ")) }
                })
                .collect();
            let mastery: Vec<&str> = class.mastery.iter().zip(&p.mastery).filter_map(|(t, n)| t.get(usize::from(*n).checked_sub(1)?)).map(|m| m.name.as_str()).collect();
            let mut line = format!("- **{}**: {}", plain(&class.name), if skills.is_empty() { "no skills yet".into() } else { plain(&skills.join(", ")) });
            if !mastery.is_empty() {
                line.push_str(&format!(". Mastery: {}", plain(&mastery.join(", "))));
            }
            lines.push(line);
        }
    }

    let worn: Vec<(String, &Gear)> = b.gear().into_iter().filter(|(_, g)| !g.is_empty()).collect();
    if !worn.is_empty() {
        lines.push("**Gear**".into());
        for (place, g) in worn {
            lines.push(format!("- {place}: {}", gear_line(c, g)));
            if let Some(p) = &g.parts {
                lines.push(format!("  - Parts: {}", parts_line(c, p)));
            }
        }
    }
    let mut row = |title: &str, names: Vec<String>| {
        if !names.is_empty() {
            lines.push(format!("**{title}**: {}", plain(&names.join(", "))));
        }
    };
    row("Spells", b.spells.iter().filter_map(|s| Some(format!("{} {}", c.spell(&s.id)?.name, s.level))).collect());
    let node = |p: &Passive| {
        let n = c.node(&p.code)?;
        Some(n.choices.get(p.choice).filter(|_| n.choices.len() > 1).map_or(n.name.clone(), |o| format!("{} ({})", n.name, o.name)))
    };
    row("Passives", b.passives.iter().filter_map(node).collect());
    row("Small nodes", b.small.iter().filter(|(_, n)| **n > 0).filter_map(|(id, n)| Some(format!("{n}x {}", c.small.iter().find(|s| &s.id == id)?.name))).collect());
    row("Elixirs", b.elixirs.iter().filter_map(|id| Some(c.elixirs.iter().find(|e| &e.id == id)?.name.clone())).collect());
    row("Pets", b.stacks.iter().filter(|(_, v)| **v > 0.0).filter_map(|(s, _)| Some(s.strip_prefix(PET)?.to_string())).collect());
    let sign = |b: &Bonus| match b.op {
        Op::Add => format!("{:+} {}", b.v, b.attr),
        Op::Base => format!("{:+}% {}", (b.v * 1000.0).round() / 10.0, b.attr),
        Op::Total => format!("x{} {}", ((1.0 + b.v) * 1000.0).round() / 1000.0, b.attr),
    };
    row("Extra stats", b.extra.iter().map(sign).collect());
    let mut assumed: Vec<String> = b.switches.iter().cloned().collect();
    assumed.extend(b.stacks.iter().filter(|(s, v)| **v > 0.0 && !s.starts_with(PET)).map(|(s, v)| format!("{v} {s}")));
    row("Counted as active", assumed);
    row("Damage from", r.parts.iter().take(5).map(|p| format!("{} {}%", p.name, (p.share * 100.0).round())).collect());

    let points = |list: &[String]| list.iter().take(3).map(|t| format!("- {}", plain(t))).collect::<Vec<_>>();
    lines.push("**Good at**".into());
    lines.extend(points(&a.strengths));
    lines.push("**Watch out for**".into());
    lines.extend(points(&a.weaknesses));
    lines.push(format!("-# Worked out from the pack's files, not measured in the game. {} effects are not counted.", r.uncounted.len()));

    let code = encode(b);
    let code = if code.chars().count() + 40 > LIMIT {
        "The import code of this build is too long for a Discord message. Use Copy code in the app and send it as a file.".to_string()
    } else {
        format!("Import code:\n```\n{code}\n```")
    };
    pack(lines, code)
}

fn cut(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.into();
    }
    s.chars().take(max).collect::<String>() + "…"
}

/// Fills messages line by line, and keeps `last` in one piece at the end.
fn pack(lines: Vec<String>, last: String) -> Vec<String> {
    let mut out = vec![String::new()];
    let mut add = |piece: String| {
        let now = out.last_mut().expect("never empty");
        if now.is_empty() {
            *now = piece;
        } else if now.chars().count() + piece.chars().count() < LIMIT {
            now.push('\n');
            now.push_str(&piece);
        } else {
            out.push(piece);
        }
    };
    for line in lines {
        // One very long line is cut at commas.
        let mut rest = line;
        while rest.chars().count() > LIMIT {
            let end = rest.char_indices().nth(LIMIT).map_or(rest.len(), |(i, _)| i);
            let at = rest[..end].rfind(", ").map_or(end, |i| i + 1);
            let tail = rest.split_off(at);
            add(rest);
            rest = tail.trim_start().to_string();
        }
        add(rest);
    }
    add(last);
    out
}

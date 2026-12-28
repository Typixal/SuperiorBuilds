# Max damage from any source

Modpack: Superior RPG. Everything here comes from reading the pack's code, data and configs. **Nothing was tested in-game.** Damage numbers are estimates before target armour, resistance and critical hits.

## The answer

Three sources beat everything else. Each suits a different fight.

| Source | Best for | Estimated damage | Why it is so high |
| --- | --- | --- | --- |
| **Endless Greater Beam** | Sustained damage, groups, anything without a damage cap | ~50,000 to 350,000 per second, per target. Doubled with Cursebound. | Damage scales with max mana × spell power, it hits 20 times a second and it ignores hit immunity. At 100% mana cost reduction it is free and never ends. |
| **Worldeater Hammerfall** | One-shots and capped bosses | ~87,000 to 1,600,000 per target, up to 64 targets, once every 2 minutes | Worldeater adds +30% more damage per Aegis stack. Aegis stacks to 256, which is ×77.8. |
| **Ragnarök execute** | Very high health targets | All of the target's remaining health | The execute threshold grows by 3% per Bleeding stack and has no boss exception. With enough stacks it works from full health. |
| Acupuncture (best spell build) | Comparison | ~228,000 per cast, ~32,500 per second | Best single spell cast, but beaten by all three above. |

> **Which one to use:** build the beam first. It has the highest damage per second and is safe at range. Switch to the slam build for Cataclysm bosses, because their damage cap limits the beam but not Worldeater's multiplier; that part still needs an in-game test.

## Build 1: Endless Greater Lightning Beam

### How the damage works

```
damage per second = max mana × 30% × 1.99 × spell power × lightning power   (beam level 5)
```

The beam pays 30% of your max mana per second and turns the *full, undiscounted* cost into damage. Mana cost reduction therefore costs no damage. It only makes the beam last longer. At 100% the cost is zero, the damage stays the same and the channel has no time limit.

### Reaching 100% mana cost reduction

| Source | Reduction | Notes |
| --- | --- | --- |
| Runic Battery pommel made of Charged Auric Ingot | 26.5% | (hardness 24 + flexibility 18 + density 11) × 0.5%. Must be on the weapon in your main hand. Needs melee mastery level 2. |
| Passive tree | 75% | 108 points from the Beastmaster Gate for the reduction alone |
| **Total** | **101.5%** | The game clamps it at 100% |

### Four classes

| Class | Skills to max | What it gives |
| --- | --- | --- |
| Battlemage | Carnage (Hex Carnage)<br>Covenant of Power<br>Arcane Might (Deepening Hex) | Carnage: up to 10 Charged stacks, ×1.5 lightning power. Covenant: 5 stacks of Lightning Affinity. Arcane Might: Arcane Vulnerability, which keeps Cursebound working. Beam hits trigger all of them. |
| Runeweaver | Apotheosis (Critical Apotheosis)<br>Elemental Nexus (Hostile Nexus) | Doubles spell crit damage for 50 s on a 60 s cooldown. Nexus adds Lightning Vulnerability to enemies near you. |
| Spellblade | Widow's Wail (Bleeding Edge) | Blood Slash applies Bleeding. That opens Cursebound and feeds the execute. |
| Berserker | Ragnarök (choose Odin) | Finishes the target once it is bleeding. See the [execute add-on](#add-on-ragnarök-execute). |

A rank 5 skill costs 12 points (1, 2, 3, 3, 3). Class unlocks cost 0, 5, 10 and 10.

### Passive route (199 points, start at the Beastmaster Gate)

This is the cheapest order I found with a route search. A better one may exist. "Cost" includes the small nodes on the way.

| # | Node | Cost | Total | Pick or effect |
| --- | --- | --- | --- | --- |
| 1 | Lone Alpha (keystone) | 26 | 26 | 60% more spell power, 30% more health, no Beastmaster pets |
| 2 | Cursebound (keystone) | 31 | 57 | +100% spell damage to bleeding, sundered or arcane-vulnerable targets. **Zero to everyone else.** |
| 3 | Casting Tempo | 5 | 62 | Choose Spell Mana Cost (10%) |
| 4 | Spell Mana Cost 1 to 10 | 7+ | 80 | 1% each |
| 5 | Projectile Efficiency | 12 | 92 | Choose Spell Mana Cost (10%) |
| 6 | Frugal Casting | 6 | 98 | 6% |
| 7 | Spell Mana Cost 1 to 6 | 6 | 104 | 1% each |
| 8 | Mana Conservation | 10 | 116 | 6%, plus leftover Spell Mana Cost nodes nearby |
| 9 | Warding Discipline | 19 | 141 | Choose Spell Mana Cost (10%), plus nearby nodes |
| 10 | Efficient Casting | 9 | 150 | 6%. The tree now gives 77%. |
| 11 | Lightning Spell Power | 9 | 161 | 2% each |
| 12 | Arcane Mastery | 7 | 168 | Spell power |
| 13 | Lightning Attunement | 11 | 179 | Choose power (8%) |
| 14 | Spell Power nodes | 20 | 199 | 1% each |

If you have fewer points, skip Cursebound and take the mana cost nodes first. Do not take **Blood Magic** (it sets max mana to 0, so the beam does nothing) or **Archmage** (its bonus depends on mana spent, which is now zero).

### Gear

| Slot | Best pick | Stats | How to get it |
| --- | --- | --- | --- |
| Armour ×4 | Mars set<br>`roacw:mars_visor` `mars_engine` `mars_leg_guards` `mars_boosters` | Each piece: +60% lightning power, +10% spell power, +350 mana | Dubious Plating, Exo Core, Mysterious Circuitry, Miracle Matter and a tech armour piece |
| Main hand | Any modular weapon with the Runic Battery pommel (a Runic Blade suits Spellblade) | 26.5% mana cost reduction | Modular Work Bench, Charged Auric Ingot |
| Spellbook | Auric Codex<br>`roacw:auric_codex` | +25% lightning power, +25% fire power, +500 mana | Charged Auric Ingots, Netherite Spell Book, Yharon Soul Fragments, Lightning Bottles, Exo Core, Ascendant Spirit Essence |
| Belt ×2 | Ethereal Talisman ×2<br>`roacw:ethereal_talisman` | Each: +25% spell power, +25% spell crit chance, +500 mana | Ascendant Spirit Essence, Divine Soulshard, Magic Cloth |
| Necklace | Statis' Curse<br>`roacw:statis_curse` | +15% spell power, +200 mana | Dragonskin, Greater Conjurer's Talisman, Ascendant Spirit Essence |
| Other curios | Anything you can put affixes and gems on |  | The upgrades matter more than the base item |

**Affixes, in order:** Stormcharged (lightning power), Mystic (spell power), Arcane (max mana), Core Intelligence (mana and spell power).<br>**Gems:** Lightning gems in armour and curios: +10% at Mythic, +15% at Ancient. They are not marked unique, so you can fill every socket with them.<br>**Spell:** Greater Lightning Beam at level 5. The Greater Beams are not blocked from random loot, so look for the scroll in spell loot. I did not find a fixed source.

### Estimated damage per second, per target

| Gear stage | Max mana | Spell power | Lightning power | Without Cursebound | With Cursebound | Build |
| --- | --- | --- | --- | --- | --- | --- |
| Crafted gear only, no affixes or gems | 3,200 | 3.9 | 6.6 | ~50,000 | ~99,000 | [Open its build](guide:beam-crafted) |
| Epic: 1 of each affix and 1 gem per item | 4,200 | 7.3 | 10.4 | ~190,000 | ~380,000 | [Open its build](guide:beam-epic) |
| Mythic: 1 of each affix and 2 gems per item | 4,500 | 8.6 | 15.2 | ~350,000 | ~700,000 | [Open its build](guide:beam-mythic) |
| Ancient: everything perfect, 6 gems per item | 4,900 | 10.2 | 35.5 | ~1,060,000 | ~2,100,000 | [Open its build](guide:beam-ancient) |

Assumes 18 items that can hold upgrades, 10 Charged stacks and 5 Lightning Affinity stacks. The last row is a theoretical ceiling.

### Rotation

1. Cast any Lightning spell so Covenant of Power switches to Lightning.
2. Hit the target with Blood Slash (Widow's Wail) until it bleeds. Cursebound blocks all spell damage until then.
3. Activate Apotheosis.
4. Hold Greater Lightning Beam. Charged reaches 10 stacks within about a minute, and Arcane Vulnerability keeps Cursebound active after the bleed ends.
5. Stay inside 24 blocks. The beam goes through enemies, so line them up. You are slowed while casting.

## Build 2: Worldeater Hammerfall

```
Hammerfall = (18 + weapon damage) × spell power × geo power        (max Greathammer mastery)
           × 1.3 (Crushing Descent) × (1 + 0.3 × Aegis stacks)
           × 2 with Cursebound   × 2 if the target is knocked down (Monarch)
```

### Four classes

| Class | Skills to max | What it gives |
| --- | --- | --- |
| Juggernaut | Worldeater<br>Warbringer (Rending Steps, Armored Advance)<br>Titan (Titan's Resolve)<br>Monarch (Crushing Impact) | The multiplier, plus the Aegis engine. Each mutilated enemy hit by the slam gives 2 Aegis and 2 more seconds. |
| Bloodripper | To the Bone (Sanguine Strikes) | Adds Bleeding, which counts as Mutilated and turns on Cursebound |
| Berserker | Ragnarök | Execute after the slam |
| Battlemage | Covenant of Power<br>Carnage | Geo Affinity after a Geo spell. Each Charged stack also gives +5% attack damage. |

### Gear

| Slot | Best pick | Why |
| --- | --- | --- |
| Main hand | Modular Greathammer, blade of Charged Auric Ingot | About 35 attack damage before upgrades. Hardness and density set its damage. |
| Weapon gems | Ballast in every socket | +9 attack damage each at Mythic, +13 at Ancient. Not unique, so they stack. |
| Weapon affixes | Murderous, Shredding | Flat attack damage and armour shred |
| Armour ×4 | Earthen Paladin set `roacw:earthen_paladin_helmet` | +15% geo power per piece |
| Helmet gems | Warlord | +12.5% attack damage each at Mythic |
| Belt ×2, necklace | Ethereal Talisman ×2, Statis' Curse | Spell power also multiplies the slam |
| Affixes on armour and curios | Bulwark (attack damage), Mystic (spell power), Geomantic (geo power) | These three multiply each other, so spread them evenly |

**Passives (199 points, Beastmaster Gate):** Lone Alpha (26), Cursebound (57), Arcane Mastery and the Spell Power nodes around it (80), the Attack Damage clusters (174), then more Spell Power. This gives about +62% attack damage and +46% spell power.

### Estimated damage per target

| Gear stage | Weapon damage | Normal slam | With 256 Aegis | Also knocked down | Build |
| --- | --- | --- | --- | --- | --- |
| Crafted gear only | 59 | ~1,100 | ~87,000 | ~174,000 | [Open its build](guide:slam-crafted) |
| Epic upgrades | 157 | ~7,200 | ~560,000 | ~1,100,000 | [Open its build](guide:slam-epic) |
| Mythic upgrades | 304 | ~21,000 | ~1,600,000 | ~3,300,000 | [Open its build](guide:slam-mythic) |
| Ancient ceiling | 550 | ~58,000 | ~4,500,000 | ~9,000,000 | [Open its build](guide:slam-ancient) |

All rows include Cursebound.

### Rotation

1. Find a pack of 20 or more mobs. Hit them until most are mutilated: Bleeding, Weakness, Lesser Weakness or Erode.
2. Use Hammerfall on the pack. 20 mutilated enemies give 40 Aegis and 40 seconds. The cooldown is 5 s at full mastery, so about 7 slams reach 256.
3. Walk to the boss while Aegis is running, and make it bleed.
4. Activate Worldeater. You have 10 s to land the next Hammerfall.

Do not use Godkiller on the way. It eats all your Aegis.

## Add-on: Ragnarök execute

```
execute threshold = 10% + 3% × Bleeding stacks + 5% × Finisher Readiness (max 3)
```

When the target's health is at or below the threshold, your next swing becomes an execute for all of its current health. Choose **Odin** on Ragnarök, and rank 5 is needed for these values.

| Bleeding stacks | Threshold | With 3 Finisher Readiness |
| --- | --- | --- |
| 0 | 10% | 25% |
| 10 (most skills stop here) | 40% | 55% |
| 25 | 85% | **100%** |
| 30 | **100%** | 100% |

Most bleeds stop at 10 stacks. Widow's Wail allows 256: each Blood Slash hit has a 50% chance to add a stack for 10 s, and rank 5 can cast one per second. Reaching 30 takes about a minute on a single target. Armour can still reduce the execute hit, but you can swing again straight away because the target stays under the threshold.

## All Greater Beams

The 12 Greater Beams have identical damage numbers. Only the school and the side effect change, so the best one is the school you have the most power in.

| Beam | ID | Effect on hit |
| --- | --- | --- |
| Lightning | `superior_lib:greater_lightning_beam` | Static Shock |
| Fire | `superior_lib:greater_fire_beam` | Smoldering |
| Blood | `superior_lib:greater_blood_beam` | Blood Vulnerability |
| Ice | `superior_lib:greater_frost_beam` | Slowness |
| Holy | `superior_lib:greater_holy_beam` | Holy Vulnerability |
| Nature | `superior_lib:greater_nature_beam` | Nature Vulnerability |
| Ender | `superior_lib:greater_ender_beam` | Ender Vulnerability |
| Evocation | `superior_lib:greater_evocation_beam` | Evocation Vulnerability |
| Geo | `superior_lib:greater_earth_beam` | Earth Exposure |
| Aqua | `superior_lib:greater_aqua_beam` | Aqua Vulnerability |
| Spirit | `superior_lib:greater_spirit_beam` | Beam contact preset |
| Symmetry | `superior_lib:greater_symmetry_beam` | Beam contact preset |

- **Damage per mana:** 1.19 at level 1, 1.99 at level 5, times spell power and school power.
- **Mana use:** 30% of max mana per second, so a full bar lasts 3.3 s without cost reduction. Lesser Beams use 15% and do half the damage per second.
- **Why Lightning is best:** the Mars set gives +240% lightning power, and Charged multiplies it by 1.5.
- **Range and cooldown at level 5:** 24 blocks, 24 s. The cooldown does not matter if the beam never ends.

### Classes that touch beams

| Class | Skill | What it does to beams |
| --- | --- | --- |
| Battlemage | Arcane Refraction | 50% chance to bounce to 5 more enemies, 30% less damage per bounce |
| Battlemage | Spellbinder Siphon | Beams that hit your shield are redirected, and Lesser Beams become Greater Beams at no extra damage penalty |
| Runeweaver | Concentrated Sorcery | Essence makes beams refund half their mana, crit more and bounce up to 6 more times |
| Runeweaver | Runic Transfiguration | Beams charge runes, pillars and tomes, and bounce up to 4 more times inside an Arcane Font |
| Runeweaver | Runic Reclamation | Lowers beam cooldowns |
| Battlemage and Runeweaver | Runic Conductor weapon | Hold to fire a beam. Two one-handed Conductors or a polearm handle make it a Greater Beam. |

**Cast the beam as a spell, not through the Runic Conductor.** The weapon version uses only 20% of your spell power, and mana above 500 counts for less. The spell version has neither limit. Other classes only have Sunbeam skills, which are a different and much weaker spell.

## Other damage sources

| Source | Verdict |
| --- | --- |
| Melee crits (Kensei, Shaman, Trickster) | Good multipliers (Lone Alpha 60%, Vampiric Oath 40%, Reckless Assault 40%, Sundered Pact 60%), but nothing that stacks without limit |
| Bows and crossbows | Marked Hunt and Stillshot each give +100%. Strong, but single-digit multipliers. |
| Guns | Best parts are Freedom Ain't Free (+150 to 250% on a shot) and Double Dealer (×2). No unlimited scaling found. |
| Summons and pets | Scale with their own stats. Twin Bond is the largest single bonus at +75%. |
| Watcher Claymore (Simply Swords) | At 5 Dread stacks the final hit kills anything at or below 25% health. I saw no boss check. A good budget execute. |
| Fallen Warrior gem | +2 to 4% of the target's current health per swing on heavy weapons |
| Giant Slaying affix | +10 to 20% of the target's current health per swing on heavy weapons. Only on dropped loot, since the pack removes it from orbs. |

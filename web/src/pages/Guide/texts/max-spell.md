# Max spell damage: Blood school, Acupuncture

Modpack: Superior RPG. Everything here comes from reading the pack's code, data and configs. **Nothing was tested in-game**, so treat damage numbers as estimates before target armour and resistance.

## Why Blood wins

Most spells scale once with spell power. Acupuncture scales twice: spell power raises both the number of needles and the damage of each needle.

```
needles     = (4 + spell level) × power
each needle = 1 + power
power       = spell power × blood spell power
```

Doubling your power gives almost four times the damage. The needles also ignore hit immunity, so all of them count, and they heal you for 25% of damage dealt. Blood is the only school with its own keystone (Blood Magic: ×1.25 spell power and ×1.5 blood power).

| Spell, late-game gear | Cooldown | Estimated damage per cast | Estimated DPS |
| --- | --- | --- | --- |
| **Acupuncture** (Blood), level 10 + two affinity rings | 14 s | **~228,000** (595 needles × 383) | ~32,500 with Spell Echo |
| Catalytic Blast III (Fire), one hit | 11 s | ~19,000 | ~1,700 |
| Extinction (Fire), impact + shockwave | 84 s | ~16,000 | ~190 |

The Fire rows use Fire's best setup: scarlet robe and staff bonus, Archmage, Lone Alpha, Cursebound, and Area Singularity's ×3. The Blood row assumes the full late build below, a bleeding target, 10 Laceration, and average crits. It leaves out Acolyte, which may add about 50% more if its Blood Needles bonus also counts for Acupuncture. That is not confirmed.

## Four classes

Class unlocks cost 0, 5, 10 and 10 points (25 total). A skill costs 12 points for rank 5 (1, 2, 3, 3, 3).

| Class | Skills to max first | What it gives |
| --- | --- | --- |
| **Battlemage** | Covenant of Power<br>Battle Echoes<br>Arcane Synergy (Resonant Echo, Twin Surge)<br>Battle Fever and Carnage | Covenant: +50% blood power, always on after you cast a Blood spell.<br>Battle Echoes: each needle has a 10% chance to become a turret that keeps firing copies for 5 s.<br>Synergy: needles can ricochet or repeat while Hastened or Charged. Battle Fever and Carnage supply those two effects. |
| **Bloodripper** | Ripping Flesh (Deep Cuts)<br>To the Bone (Sanguine Strikes)<br>Blood Offering (Overflowing Affinity) | Laceration: −3% blood resistance per level, up to 10 levels.<br>To the Bone: War Sickle hits make lacerated targets bleed, which Cursebound needs.<br>Blood Offering: Blood kills can add 3 levels of Blood Affinity (+30%) while Reap is ready. |
| **Runeweaver** | Apotheosis (Critical Apotheosis)<br>Elemental Nexus (Hostile Nexus) | Doubles spell crit damage for up to 50 s, on a 60 s cooldown.<br>Hostile Nexus adds blood vulnerability inside its area. |
| **Vampire** | Acolyte (Sanguine Offering)<br>Unholy Eucharist<br>Bloodletting (Blood Echo) | Up to +100% Blood Needles damage at 100 Bloodlust. Blood hits refill Bloodlust.<br>Blood Echo lets needles ricochet to nearby enemies. |

**Order:** Battlemage, Bloodripper, Runeweaver, Vampire. Later skills in a class need more points spent in that class first, so expect some filler picks. Charged boosts Lightning power, not Blood; here it only switches on Arcane Synergy.

## Passive tree

Start at **Warlock**. This is the cheapest route I found with a route search, in order. "Cost" includes the nodes along the way. A better one may exist.

| # | Node | Cost | Total | Effect |
| --- | --- | --- | --- | --- |
| 1 | **Blood Magic** (keystone) | 17 | 17 | ×1.25 spell power, ×1.5 blood power, ×1.25 spell crit damage. No mana; spells cost health instead. |
| 2 | **Spell Echo** | 13 | 30 | Repeats an instant spell for free, every 8 s |
| 3 | **Cursebound** (keystone) | 27 | 57 | +100% spell damage to bleeding, sundered or arcane-vulnerable targets. **Zero** to everyone else. |
| 4 | **Lone Alpha** (keystone, Beastmaster side) | 37 | 94 | ×1.6 spell power, ×1.3 health, no beastmaster pets |
| 5 | Support Casting | 6 | 100 | +10% cooldown reduction |
| 6 | Spell Weave | 7 | 107 | +5% spell crit chance, +10% cooldown reduction |
| 7 | Spell Tempo | 10 | 117 | +10% cooldown reduction |
| 8 | Construct Network | 5 | 122 | +10% spell power |
| 9 | Critical Hex | 13 | 135 | +10% spell power, +18% spell crit damage |
| 10 | Projectile Control | 9 | 144 | +12% magic projectile damage |
| 11 | Blood Spell Power 1 to 6 (pick the Blood option) | 6 | 150 | +9% blood power |
| 12 | Blood Attunement | 11 | 161 | +8% blood power, plus the nodes on the way |
| 13 | Arcane Momentum | 11 | 172 | +12% magic projectile damage |
| 14 | Invocation Mastery | 5 | 177 | +18% spell crit damage |
| 15 | Arcane Mastery | 11 | 188 | +8% spell power |
| 16 | Warlock spell projectile damage 1 to 6, then Spell Critical Hit Damage | 12 | 200 | Small stat nodes |

> **If you cannot keep a target bleeding, skip Cursebound.** Do not take Acritical, Archmage or Mana Burn: Blood Magic locks them out. Past 200 points, take the remaining Warlock spell power and Intelligence nodes.

## Gear

| Slot | Best pick | Stats | How to get it |
| --- | --- | --- | --- |
| Armour ×4 | **Flesh Mass set**<br>`hazennstuff:flesh_mass_*` | Each piece: +15% spell power, +15% blood power | Cultist piece + Blood Runes + Zenalite Ingots + Divine Mold |
| Main hand | **The Blood Staff**<br>`irons_spellbooks:blood_staff` | +15% blood power, +5% spell power | Dead King |
| Swap weapon | **Modular War Sickle** | Applies Laceration and Bleeding | Unlocked by Bloodripper |
| Spellbook | **Sanguine Testament III**<br>`somakespells:sanguine_testament_3_spell_book` | +25% blood power, 12 spell slots | Craft tier I, then use the Upgrade Forge twice. Tier III needs a Dark Gem of the Living Void. |
| Belt ×2 | **Ethereal Talisman ×2**<br>`roacw:ethereal_talisman` | Each: +25% spell power, +25% spell crit chance | Ascendant Spirit Essence + Divine Soulshard + Magic Cloth |
| Necklace | **Statis' Curse**<br>`roacw:statis_curse` | +15% spell power | Dragonskin + Greater Conjurer's Talisman + Ascendant Spirit Essence |
| Charm | **Blood Echo**<br>`traveloptics:blood_echo` | +15% blood power, plus a random Blood spell (can be Acupuncture) | Dungeon loot, Enraged Dead King. Right-click with 180 XP. |
| Ring ×2 | **Ring of Affinity: Acupuncture ×2**<br>`irons_spellbooks:affinity_ring` | Each: +1 Acupuncture level, even past the level 10 cap | Mithril Scrap + bucket, then combine with an Acupuncture scroll in the Arcane Anvil |

### Upgrades on each item

- **Upgrade orbs:** 3 Blood Upgrade Orbs per item, +5% blood power each. The estimates above do not include them, so this is extra damage.
- **Gems:** Blood gems, +10% at Mythic and +15% at Ancient. They fit armour, curios and caster weapons.
- **Affixes:** Sanguine (blood power, up to about 20% at Ancient), then Mystic (spell power), then Spell Critical on curios. Take Cooldown on one or two armour pieces.
- **Consumable:** Blood Affinity Elixir, up to +50% blood power.

**What to skip:** Spell Power mod gear (scarlet or glacier robes, arsenal staves) does nothing for Blood. Murasama, Phaseblade and Phaseslayer from `roacw` give ×1.15 spell power and would beat the staff, but I found no recipe or loot source for them.

## Rotation

1. Cast any cheap Blood spell so Covenant of Power switches to Blood.
2. Hit the target with the War Sickle until it has Laceration **and Bleeding**.
3. Activate Apotheosis and drink the Blood Affinity Elixir.
4. Swap to the Blood Staff and cast **Acupuncture**. Spell Echo repeats it half a second later.
5. Keep the sickle on the target until Acupuncture is ready again (about 14 s). Lifesteal pays back the health cost.

Filler Blood spells: Blood Needles (also counts for Acolyte) and Blood Slash for groups.

## Progression

| Stage | Setup | Estimated damage per cast | Build |
| --- | --- | --- | --- |
| Start (17 passive points) | Cultist set, Blood Staff, Sanguine Testament I, Acupuncture 5, Blood Magic | ~160 | [Open its build](guide:needles-start) |
| Mid (100 points) | Same armour, Testament II, Covenant rank 3, Acupuncture 8, all three keystones, Spell Echo | ~1,800, or ~3,600 with the echo | [Open its build](guide:needles-mid) |
| Late (200 points) | Everything on this page | ~228,000, or ~456,000 with the echo | [Open its build](guide:needles-late) |

The late jump is this large because damage grows with the square of power.

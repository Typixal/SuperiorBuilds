"""Writes the stages of the two damage guides as builds: `python -B tools/guide_builds.py`.

Everything here comes from `content/pages/max-damage.html` and `max-spell.html`. What a guide does not
name stays empty in the build and is listed in its notes, so nothing here is a guess.
"""
import json
import pathlib

OUT = pathlib.Path(__file__).parent.parent / "content/data/builder/guide_builds.json"
AURIC, PLAIN = "roacw_charged_auric_ingot", "diamond"
AFFIX, GEM = "apotheosis:curios/attribute/", "irons_spellbooks:"
# What the damage tables mean by a gear stage: rarity of the upgrades and gems per item.
STAGES = {"crafted": (None, 0), "Epic": ("epic", 1), "Mythic": ("mythic", 2), "Ancient": ("ancient", 6)}

# Skills in the order each class unlocks them.
CHAINS = {
    "battlemage": ["Warpath", "Spellbinder Siphon", "Spellbound Chains", "Battlefever", "Carnage", "Covenant of Power", "Arcane Synergy",
                   "Jupiter's Gift", "Arcane Might", "Battle Echoes"],
    "runeweaver": ["First Inscription", "Residual Magic", "Elemental Nexus", "Living Scripture", "Binding Sigil", "Runic Passage", "Gravitic Script",
                   "Forgotten Monolith", "Runic Transfiguration", "Elemental Adaptation", "Astral Armament", "Prismatic Fracture", "Runic Reclamation",
                   "Concentrated Sorcery", "Apotheosis"],
    "spellblade": ["Spellweaver", "Despair", "Excalibur", "Forlorn", "Callandor", "Aeglos", "Glamdring", "Widows Wail"],
    "berserker": ["Jörmungandr", "Hati", "Sköll", "Fafnir", "Gjallarhorn", "Valkyrja", "Einherjar", "Ragnarök"],
    "juggernaut": ["Conqueror", "Titan", "Colossus", "Warlord", "Overlord", "Godkiller", "Warbringer", "Monarch", "Tyrant", "Dreadnought",
                   "Mountain Splitter", "Bulwark", "Harbinger", "Worldeater"],
    "bloodripper": ["Ripping Flesh", "To the Bone", "Blood Fever", "Blood Pact", "Spray Of Blood", "Blood Siphon", "Crimson Cleave",
                    "Marked For Death", "Reap", "Blood Offering"],
    "vampire": ["Unholy Eucharist", "Acolyte", "Hemorrhage", "Cloak Of Blood", "Christened In Blood", "Scarlet Shadow", "Black Sacrament",
                "Vourdalak", "Blood Bath", "Obelisk Of Flesh", "Dark Flight", "Rite Of The Red Court", "Bloodletting"],
}


def pick(name, skills, mastery=(), rank=5):
    """A class with the named skills at `rank`, their named perks, and what must be unlocked before them at rank 1."""
    chain = CHAINS[name]
    last = max(chain.index(s) for s in skills)
    return {"id": name, "skills": {s: rank if s in skills else 1 for s in chain[:last + 1]},
            "picks": sorted(f"{s}|{p}" for s, perks in skills.items() for p in perks), "mastery": list(mastery)}


def gear(item="", affixes=(), gems=(), rarity=None, count=0, parts=None):
    up = lambda ids: [{"id": i, "rarity": rarity} for i in ids] if rarity else []
    return {"item": item, "parts": parts, "affixes": up(affixes), "gems": up(gems) * count, "enchants": []}


def part(name, material=PLAIN, **slots):
    return {"id": name, "material": material, "slots": {k[1:]: v for k, v in slots.items()}}


def nodes(*chosen):
    return [{"code": c, "choice": n} for c, n in chosen]


def curios(items, *upgrades):
    return [{"slot": slot, "gear": gear(item, *upgrades)} for slot, item in items]


def notes(text, gaps):
    return text + "\n\nNot in the guide, so left empty here:\n" + "\n".join("- " + g for g in gaps)


def entry(ident, name, why, strengths, weaknesses, text, gaps, **build):
    return {"id": ident.lower().replace(" ", "-"), "why": why, "strengths": strengths, "weaknesses": weaknesses,
            "build": {"name": name, "notes": notes(text, gaps), **build}}


# Cursebound blocks all spell damage unless the target has one of these. The guides see to it, so it is switched on.
OPEN = "Target has Bleeding or Target has Sundering or Target has Arcane Vulnerability"
FILLER = "Skills at rank 1 are only there to unlock the later ones. Choose better fillers if you like."
TALISMANS = [("belt", "roacw:ethereal_talisman")] * 2 + [("necklace", "roacw:statis_curse")]


def beams():
    affixes = [AFFIX + a for a in ("stormcharged", "mystic", "arcane", "core_intelligence")]
    classes = [
        pick("battlemage", {"Carnage": ["Hex Carnage"], "Covenant of Power": [], "Arcane Might": ["Deepening Hex"]}),
        pick("runeweaver", {"Apotheosis": ["Critical Apotheosis"], "Elemental Nexus": ["Hostile Nexus"]}),
        pick("spellblade", {"Widows Wail": ["Bleeding Edge"]}),
        pick("berserker", {"Ragnarök": ["Odin"]}),
    ]
    blade = part("handle_normal", _0=part("guard_normal", _0=part("blade_runic")), _1=part("pommel_runic_battery", AURIC))
    for stage, (rarity, count) in STAGES.items():
        worn = (affixes, [GEM + "lightning"], rarity, count)
        gaps = [
            "Hands, rings, charm and the other curios: \"anything you can put affixes and gems on\". The guide's numbers count 18 items with upgrades, this build has 9.",
            "The weapon's other parts. Only the pommel is named; the rest is the workshop's diamond.",
            "Weapon mastery, elixirs, enchantments, and the options of the Berserker and Spellblade skills on the way.",
        ]
        if rarity:
            gaps.append("Gems in the weapon. The Storm Gem does not go in a Runic Blade.")
        yield entry(
            f"beam {stage}", f"Greater Lightning Beam ({stage})",
            ["The beam's damage grows with max mana times spell power times Lightning power, and it hits 20 times a second.",
             "With the Runic Battery pommel and the passive tree it costs no mana, so it never ends."],
            ["The highest damage per second of the guide", "Goes through groups and works at range"],
            ["Hits only bleeding, sundered or arcane-vulnerable targets because of Cursebound", "You are slowed while casting"],
            "Build 1 of the Max Damage guide. " + ("Crafted gear without affixes or gems. " if not rarity else
                f"{stage} upgrades: one of each affix and {count} gem{'s' if count > 1 else ''} per item. ")
            + "Exploits are switched on, because the guide counts on 100% mana cost reduction" + (" and on copies of the same gem. " if rarity else ". ")
            + "Charged stands at 10 stacks, as in the guide. " + FILLER,
            gaps, classes=classes, weapon=gear(affixes=affixes, rarity=rarity, parts=blade),
            armor=[gear("roacw:mars_" + p, *worn) for p in ("visor", "engine", "leg_guards", "boosters")],
            curios=curios([("spellbook", "roacw:auric_codex"), *TALISMANS], *worn),
            spells=[{"id": "superior_lib:greater_lightning_beam", "level": 5, "hits": 1.0}],
            passives=nodes(("CBK01", 0), ("CWK02", 0), ("WN14", 1), ("WN26", 1), ("WN16", 0), ("WN18", 0), ("VN28", 1), ("VN17", 0), ("CWN16", 0),
                           ("school_lightning_attunement__endpoint__attunement", 0)),
            small={"warlock_1_reduced_spell_mana_cost": 29, "warlock_1_5_increased_lightning_spell_power": 6,
                   "warlock_2_increased_lightning_spell_power": 3, "warlock_1_increased_spell_power": 20},
            roll="high" if stage == "Ancient" else "middle", switches=[OPEN],
            stacks={"Average Charged": 10}, exploits=True)


def slams():
    worn = [AFFIX + a for a in ("bulwark", "mystic", "geomantic")]
    classes = [
        pick("juggernaut", {"Worldeater": [], "Warbringer": ["Rending Steps", "Armored Advance"], "Titan": ["Titan's Resolve"], "Monarch": ["Crushing Impact"]}, [2]),
        pick("bloodripper", {"To the Bone": ["Sanguine Strikes"]}),
        pick("berserker", {"Ragnarök": ["Odin"]}),
        pick("battlemage", {"Covenant of Power": [], "Carnage": []}),
    ]
    hammer = part("handle_polearm", _0=part("blade_greathammer", AURIC))
    for stage, (rarity, count) in STAGES.items():
        gaps = [
            "Spellbook, charm, rings, hands and other curios.",
            "The Geo spell that switches Covenant of Power to Geo.",
            "The hammer's handle. Only the head is named; the handle is the workshop's diamond.",
            "Weapon mastery apart from Crushing Descent, elixirs, enchantments, and the options of the Berserker skills on the way.",
            "The notables inside the attack damage clusters. The guide only gives their sum, which stands here as small nodes.",
        ]
        if rarity:
            gaps.append("Gems outside the weapon and the helmet.")
        armor = [gear("roacw:earthen_paladin_" + p, worn, ["apotheosis:core/warlord"] if p == "helmet" else [], rarity, count)
                 for p in ("helmet", "chestplate", "leggings", "greaves")]
        yield entry(
            f"slam {stage}", f"Worldeater Hammerfall ({stage})",
            ["Worldeater turns every Aegis stack into 30% more damage on the next Hammerfall.",
             "Each mutilated enemy hit by the slam gives two more stacks, so a pack of mobs charges it."],
            ["One slam that can finish a boss", "Hits up to 64 targets"],
            ["Once every two minutes", "Needs a pack of mobs to charge Aegis first"],
            "Build 2 of the Max Damage guide. " + ("Crafted gear without affixes or gems. " if not rarity else
                f"{stage} upgrades with {count} gem{'s' if count > 1 else ''} in the weapon and the helmet. ")
            + "The guide's big number is one slam with 256 Aegis; the damage per second here is the average over a minute. "
            "Exploits are switched on, because 256 stacks" + (" and copies of the same gem need it. " if rarity else " need it. ") + FILLER,
            gaps, classes=classes,
            weapon=gear(affixes=["apotheosis:heavy_weapon/attribute/murderous", "apotheosis:heavy_weapon/attribute/shredding"],
                        gems=["apotheosis:core/ballast"], rarity=rarity, count=count, parts=hammer),
            armor=armor, curios=curios(TALISMANS, worn, [], rarity),
            passives=nodes(("CBK01", 0), ("CWK02", 0), ("CWN16", 0)),
            small={"warlock_1_increased_spell_power": 38, "vanguard_1_increased_attack_damage": 62},
            stacks={"Aegis": 256}, switches=[OPEN, "Target has Bleeding", "Target has Laceration", "Target has Mutilate"],
            roll="high" if stage == "Ancient" else "middle", exploits=True)


def needles():
    acupuncture = lambda level, hits: [{"id": "irons_spellbooks:acupuncture", "level": level, "hits": float(hits)}]
    cultist = [gear("irons_spellbooks:cultist_" + p) for p in ("helmet", "chestplate", "leggings", "boots")]
    book = lambda n: [("spellbook", f"somakespells:sanguine_testament_{n}spell_book")]
    why = ["Spell power raises both the number of needles and the damage of each one.", "The needles ignore the short immunity after a hit, so all of them count."]
    strong = ["The strongest single spell cast of the guide", "Heals for a quarter of the damage"]
    hits = "The hits of Acupuncture are its needles at this build's power: (4 + spell level) times spell power times Blood power. Change them when you change either power. "

    def stage(row, name, text, gaps, weak, **build):
        return entry(f"needles {row}", f"Acupuncture ({name})", why, strong, weak, "The Max Spell Damage guide, " + text + hits, gaps, **build)

    yield stage("start", "start, 17 points", "first stage, with 17 passive points. ",
                ["Classes and skills. The guide's list is for the finished build.", "Belts, necklace, charm and rings.", "Affixes, gems, enchantments and elixirs."],
                ["Every cast costs health instead of mana"],
                weapon=gear("irons_spellbooks:blood_staff"), armor=cultist, curios=curios(book("")), spells=acupuncture(5, HITS["start"]), passives=nodes(("WK01", 0)))
    yield stage("mid", "mid, 100 points", "second stage, with 100 passive points. ",
                ["Classes and skills apart from Covenant of Power at rank 3.", "Belts, necklace, charm and rings.", "Affixes, gems, enchantments and elixirs.",
                 "What makes the target bleed. Without it Cursebound blocks all spell damage."],
                ["Every cast costs health instead of mana", "Hits only bleeding, sundered or arcane-vulnerable targets because of Cursebound"],
                classes=[pick("battlemage", {"Covenant of Power": []}, rank=3)],
                weapon=gear("irons_spellbooks:blood_staff"), armor=cultist, curios=curios(book("2_")), spells=acupuncture(8, HITS["mid"]),
                passives=nodes(("WK01", 0), ("WK02", 0), ("CWK02", 0), ("CBK01", 0), ("WN23", 1)), switches=[OPEN])
    blood, up = [AFFIX + "sanguine", AFFIX + "mystic"], "ancient"
    late = [("belt", "roacw:ethereal_talisman")] * 2 + [("necklace", "roacw:statis_curse"), ("charm", "traveloptics:blood_echo")]
    armor = [gear("hazennstuff:flesh_mass_" + p, blood + ([AFFIX + "cooldown"] if p in ("helmet", "chestplate") else []), [GEM + "blood"], up, 1)
             for p in ("helmet", "chestplate", "leggings", "boots")]
    yield stage("late", "late, 200 points", "last stage, with 200 passive points and Ancient upgrades. The guide does not say which upgrades its 595 needles count, and this build has more. " + FILLER + " ",
                ["The War Sickle you swap to for Laceration and Bleeding. The builder holds one weapon at a time.",
                 "Blood Upgrade Orbs. The builder does not know them.",
                 "How many sockets each item has. One gem per item stands here.",
                 "The filler spells Blood Needles and Blood Slash, the spells on the rings, and the random spell of Blood Echo.",
                 "Hands and other curios, weapon mastery and enchantments."],
                ["Every cast costs health instead of mana", "Hits only bleeding, sundered or arcane-vulnerable targets because of Cursebound"],
                classes=[
                    pick("battlemage", {"Covenant of Power": [], "Battle Echoes": [], "Arcane Synergy": ["Resonant Echo", "Twin Surge"], "Battlefever": [], "Carnage": []}),
                    pick("bloodripper", {"Ripping Flesh": ["Deep Cuts"], "To the Bone": ["Sanguine Strikes"], "Blood Offering": ["Overflowing Affinity"]}),
                    pick("runeweaver", {"Apotheosis": ["Critical Apotheosis"], "Elemental Nexus": ["Hostile Nexus"]}),
                    pick("vampire", {"Acolyte": ["Sanguine Offering"], "Unholy Eucharist": [], "Bloodletting": ["Blood Echo"]}),
                ],
                weapon=gear("irons_spellbooks:blood_staff", blood, [GEM + "blood"], up, 1), armor=armor,
                curios=curios([*book("3_"), *late], [*blood, AFFIX + "spell_critical"], [GEM + "blood"], up, 1)
                + curios([("ring", "irons_spellbooks:affinity_ring")] * 2, [*blood, AFFIX + "spell_critical"], [GEM + "blood"], up, 1),
                switches=[OPEN, "Target has Bleeding", "Target has Laceration"], spells=acupuncture(12, HITS["late"]), elixirs=["blood_affinity_elixir"],
                passives=nodes(("WK01", 0), ("WK02", 0), ("CWK02", 0), ("CBK01", 0), ("WN23", 1), ("WN38", 1), ("CWN06", 1), ("WN36", 1), ("WN31", 1),
                               ("WN05", 0), ("school_blood_attunement__endpoint__attunement", 0), ("WN33", 1), ("WN40", 1), ("CWN16", 0)),
                small={"warlock_1_5_increased_blood_spell_power": 6, "warlock_1_increased_magic_projectile_damage": 6, "warlock_2_to_spell_critical_hit_damage": 6})


# Needles per cast. A test compares them with the power of the finished build.
HITS = {"start": 33, "mid": 90, "late": 1496}

if __name__ == "__main__":
    rows = [*beams(), *slams(), *needles()]
    OUT.write_text("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n", encoding="utf-8", newline="\n")
    print(len(rows), "guide builds")

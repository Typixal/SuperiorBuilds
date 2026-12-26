"""Run from the project folder: python -B -m unittest discover -s tools"""
import unittest

import extract_builder as x


class RankValues(unittest.TestCase):
    def test_plain_number_is_the_same_at_every_rank(self):
        self.assertEqual(x.rank_values(0.25, {}), [0.25] * 5)

    def test_per_level_grows_with_rank(self):
        self.assertEqual(x.rank_values({"per_level": 0.02}, {}), [0.02, 0.04, 0.06, 0.08, 0.1])

    def test_first_then_per_level(self):
        self.assertEqual(x.rank_values({"first": 0.1, "per_level": 0.05}, {}), [0.1, 0.15, 0.2, 0.25, 0.3])

    def test_list_is_read_by_rank(self):
        self.assertEqual(x.rank_values([0, 0, 0.25, 0.5, 0.75], {}), [0, 0, 0.25, 0.5, 0.75])

    def test_name_looks_up_a_shared_value(self):
        self.assertEqual(x.rank_values("$bonus", {"bonus": {"per_level": 1}}), [1, 2, 3, 4, 5])

    def test_perk_values_start_at_the_rank_that_unlocks_the_perk(self):
        got = x.rank_values({"from_perk": "steady", "first": 0.01, "per_level": 0.01, "inactive": 0}, {}, {"steady": 3})
        self.assertEqual(got, [0, 0, 0.01, 0.02, 0.03])

    def test_unknown_shapes_are_not_guessed(self):
        self.assertIsNone(x.rank_values({"fact": "random_unit"}, {}))
        self.assertIsNone(x.rank_values("$missing", {}))


class Overlay(unittest.TestCase):
    def test_replace_swaps_whole_keys_and_keeps_the_rest(self):
        base = {"name": "a", "slots": {"0": 1}, "attributes": [1]}
        x.overlay(base, {"name": "a", "replace": {"attributes": [2]}, "remove": ["slots"]})
        self.assertEqual(base, {"name": "a", "attributes": [2]})


class Slots(unittest.TestCase):
    def test_largest_size_wins_and_merged_slots_disappear(self):
        files = [("belt", {}), ("belt", {"size": 2}), ("belt", {"size": 1}), ("waist", {"size": 1}), ("talisman", {"size": 0})]
        got = x.slot_counts(files, [{"from": "waist", "to": "belt"}, {"from": "talisman", "to": "charm"}], ["belt", "waist", "talisman"])
        self.assertEqual(got, {"belt": 2})

    def test_slot_without_a_size_has_one(self):
        self.assertEqual(x.slot_counts([("back", {"order": 80})], [], ["back"]), {"back": 1})

    def test_slot_not_given_to_players_is_zero(self):
        self.assertEqual(x.slot_counts([("curio", {})], [], []), {"curio": 0})


class Enchantments(unittest.TestCase):
    def test_reads_maximum_levels(self):
        cfg = '"minecraft:sharpness" {\n    # note\n    I:"Max Level"=11\n    B:Treasure=false\n}\n"a:b" {\n    I:"Max Level"=1\n}\n'
        self.assertEqual(x.enchant_levels(cfg), {"minecraft:sharpness": 11, "a:b": 1})


class SpellFormula(unittest.TestCase):
    POWER = ("inv", "getSpellPower", 2, "F", False)

    def f(self, *ops):
        return x.damage_formula([("load",), ("load",), ("load",), *ops])

    def test_power_alone(self):
        self.assertEqual(self.f(self.POWER, ("ret",)), {"add": 0, "power": 1, "level": 0, "weapon": 0})

    def test_scaled_power(self):
        self.assertEqual(self.f(self.POWER, ("num", 1.5), ("*",), ("ret",))["power"], 1.5)

    def test_constant_plus_scaled_power(self):
        got = x.damage_formula([("num", 5.0), ("load",), ("load",), ("load",), self.POWER, ("num", 2.0), ("*",), ("+",), ("ret",)])
        self.assertEqual((got["add"], got["power"]), (5.0, 2.0))

    def test_weapon_damage_is_marked(self):
        got = self.f(self.POWER, ("load",), ("inv", "getWeaponDamage", 1, "F", True), ("+",), ("ret",))
        self.assertEqual((got["power"], got["weapon"]), (1, 1))

    def test_unknown_steps_are_not_guessed(self):
        self.assertIsNone(self.f(self.POWER, ("?",), ("ret",)))
        self.assertIsNone(self.f(self.POWER, self.POWER, ("*",), ("ret",)))


class FakeClass:
    """Just enough of a class file: methods as readable steps."""
    parent = None

    def __init__(self, methods):
        self.methods = {k: k for k in methods}
        self.steps = methods

    def ops(self, code, level_slot=None, jumps=False):
        return self.steps[code]


class Helpers(unittest.TestCase):
    POWER = ("inv", "getSpellPower", 2, "F", False)

    def test_follows_the_class_own_helpers(self):
        c = FakeClass({
            ("getDamage", "(ILv;)F"): [("load", 0), ("level",), ("load", 2), ("inv", "half", 2, "F", False), ("num", 3), ("+",), ("ret",)],
            ("half", "(ILv;)F"): [("load", 0), ("level",), ("load", 2), self.POWER, ("num", 0.5), ("*",), ("ret",)]})
        self.assertEqual(x.method_formula(c, "getDamage"), {"add": 3, "power": 0.5, "level": 0, "weapon": 0})

    def test_assumes_there_is_a_caster(self):
        c = FakeClass({("getDamage", "(ILv;)F"): [
            ("load", 2), ("ifnonnull", 4), ("num", 7), ("ret",), ("load", 0), ("level",), ("load", 2), self.POWER, ("ret",)]})
        self.assertEqual(x.method_formula(c, "getDamage")["power"], 1)

    def test_bare_power_multiplier_is_its_own_term(self):
        c = FakeClass({("getDamage", "(ILv;)F"): [
            ("num", 8), ("load", 0), ("load", 2), ("inv", "getEntityPowerMultiplier", 1, "F", False), ("*",), ("ret",)]})
        self.assertEqual(x.method_formula(c, "getDamage")["mult"], 8)

    def test_a_limit_or_an_unknown_value_is_not_guessed(self):
        limit = FakeClass({("getDamage", "(ILv;)F"): [("num", 9), ("load", 0), ("level",), ("load", 2), self.POWER, ("inv", "min", 2, "F", True), ("ret",)]})
        self.assertIsNone(x.method_formula(limit, "getDamage"))
        loop = FakeClass({("getDamage", "(ILv;)F"): [("goto", 0)]})
        self.assertIsNone(x.method_formula(loop, "getDamage"))

    def test_picks_the_damage_method_by_name(self):
        c = FakeClass({
            ("getDamageSource", "(Lv;)Lsource;"): [("load", 0), ("ret",)],
            ("getStrikeDamage", "(ILv;)F"): [("load", 0), ("level",), ("load", 2), self.POWER, ("num", 0.6), ("*",), ("ret",)]})
        self.assertEqual(x.damage_methods(c), {"getStrikeDamage": {"add": 0, "power": 0.6, "level": 0, "weapon": 0}})

    def test_a_spell_uses_its_damage_method_then_its_tooltip(self):
        power = [("load", 0), ("level",), ("load", 2), self.POWER, ("ret",)]
        c = FakeClass({("getStrikeDamage", "(ILv;)F"): power, ("getPulseDamage", "(ILv;)F"): power[:-1] + [("num", 2), ("/",), ("ret",)]})
        c.numbers = lambda: {"baseSpellPower": 5, "spellPowerPerLevel": 2}
        got = x.spell_facts(c)
        self.assertEqual((got["base"], got["per"], got["formula"]["power"]), (5, 2, 1))
        self.assertEqual({k: v["power"] for k, v in got["parts"].items()}, {"getPulseDamage": 0.5})

    def test_casting_again_for_free_is_another_hit(self):
        power = [("load", 0), ("level",), ("load", 2), self.POWER, ("ret",)]
        spell = lambda again: FakeClass({("getDamage", "(ILv;)F"): power, ("getRecastCount", "(ILv;)I"): again + [("ret",)]})
        for again, times in (([("num", 5)], 5), ([("level",), ("num", 2), ("+",)], [2, 1]), ([("num", 2)], None)):
            c = spell(again)
            c.numbers = lambda: {"baseSpellPower": 5}
            self.assertEqual(x.spell_facts(c)["formula"].get("times"), times)


class LibrarySpells(unittest.TestCase):
    NATIVE = {"irons_spellbooks:chain_lightning": {"base": 15, "per": 5, "formula": {"add": 0, "power": 1, "level": 0, "weapon": 0}}}

    def test_a_value_becomes_a_start_and_a_step_per_level(self):
        self.assertEqual(x.grow(3), 3)
        self.assertEqual(x.grow({"base": 4, "per_level": 1.5}), [2.5, 1.5])
        self.assertEqual(x.grow([6, 8, 10]), [4, 2])
        self.assertIsNone(x.grow([1, 2, 5]))

    def test_every_school_of_a_family_uses_the_native_spell(self):
        d = {"type": "native_family", "family": "chain", "variants": "all", "template": {"native_spell": "irons_spellbooks:chain_lightning"}}
        got = x.library_spells([("elemental_chain", d)], self.NATIVE, ["superior_lib:fire_chain", "superior_lib:ember_slash"])
        self.assertEqual(list(got), ["superior_lib:fire_chain"])
        self.assertEqual((got["superior_lib:fire_chain"]["base"], got["superior_lib:fire_chain"]["per"]), (15, 5))

    def test_own_names_and_families_with_their_own_power(self):
        d = {"type": "native_family", "family": "lance", "variant_ids": {"fire": "firemark"}, "template": {"native_spell": "irons_spellbooks:lightning_lance"}}
        got = x.library_spells([("lances", d)], self.NATIVE, ["superior_lib:firemark"])["superior_lib:firemark"]
        self.assertEqual(got["formula"], {"mult": [12, 2]})

    def test_weapon_damage_replaces_the_formula(self):
        d = {"native_spell": "irons_spellbooks:lightning_lance", "damage": {"weapon_multiplier": 0.25}}
        got = x.library_spells([("ember_slash", d)], self.NATIVE, ["superior_lib:ember_slash"])["superior_lib:ember_slash"]
        self.assertEqual(got["formula"], {"weapon": 0.25})

    def test_plain_strikes_use_base_damage_as_power(self):
        d = {"type": "targeted_strike", "damage": {"base": 5, "per_level": 0.5}}
        got = x.library_spells([("shock", d)], self.NATIVE, ["superior_lib:shock"])["superior_lib:shock"]
        self.assertEqual(got["formula"], {"mult": [4.5, 0.5]})

    def test_a_stage_counts_school_power_above_one(self):
        d = {"impacts": {"pulse": {"flat": {"base": 4, "per_level": 1.5}, "spell_power": 0.35, "school_power_bonus": 4}},
             "delivery": {"pulse_interval_ticks": 10, "duration_ticks": {"flat": {"base": 180, "per_level": 20}}}}
        self.assertEqual(x.staged(d), [{"add": [-1.5, 1.5], "mult": 0.35, "times": [16, 2], "school": 4}])


class Affix(unittest.TestCase):
    def test_range_is_minimum_to_last_step(self):
        self.assertEqual(x.step_range({"min": 0.05, "steps": 5, "step": 0.01}), [0.05, 0.1])

    def test_plain_value(self):
        self.assertEqual(x.step_range(3), [3, 3])


class Waves(unittest.TestCase):
    def test_a_variant_keeps_its_share_of_the_weapon(self):
        plain = {"mode": "spell", "fallback_base": 8, "fallback_per_level": 2}
        d = {"family": "ground_wave", "template": {"type": "expanding_ground_wave", "damage": plain},
             "variants": {"superior_lib:ice_wave": {}, "superior_lib:geo_wave": {"damage": {"mode": "spell_and_weapon", "weapon_multiplier_base": 0.5, "weapon_multiplier_per_level": 0.1}}}}
        got = x.library_spells([("elemental_waves", d)], {}, ["superior_lib:ice_wave", "superior_lib:geo_wave"])
        self.assertEqual(got["superior_lib:ice_wave"]["formula"], {"mult": [6, 2]})
        self.assertEqual(got["superior_lib:geo_wave"]["formula"], {"mult": [6, 2], "blade": [0.4, 0.1]})


class MorePassives(unittest.TestCase):
    """The notables that the build guide's own list lacks."""
    TREE = "data/superior/skills/traits_mandala_v6/"

    def node(self, title, *tags, text=(), native=None, kind="notable"):
        tags = ["mandala_tree:warlock", "mandala_kind:" + kind, *tags] + (["mandala_native_spell:" + native] if native else [])
        return {"title": title, "tags": tags, "description": [{"text": t} for t in text], "iconTexture": "m:none.png",
                "requirements": [{"costs": {"superior_skills:warlock": 5}}]}

    def run_one(self, name, node, effects=None, names=None, listed=(), extra=()):
        pack = FakePack((self.TREE + name + ".json", node), *extra)
        pack.names = names or {}
        pack.file = lambda path: None
        got = x.more_passives(pack, {"ks": [["X1", n] for n in listed]}, effects or {})
        return got[0] if got else None

    def test_a_choice_keeps_its_numbers(self):
        got = self.run_one("school_lightning_attunement__endpoint__attunement", self.node("§f✧ §7Lightning Attunement",
            "mandala_choice_option:power|Lightning Spell Power", "mandala_choice_effect:power|8%", "mandala_choice_presentation_attribute:power|irons_spellbooks:lightning_spell_power",
            text=["{attribute:irons_spellbooks:lightning_spell_power}"]))
        self.assertEqual((got["name"], got["code"], got["tree"], got["points"]), ("Lightning Attunement", "school_lightning_attunement__endpoint__attunement", "warlock", 5))
        self.assertEqual(got["choices"], [{"name": "8% Lightning Spell Power", "attr": "Lightning spell power", "op": "%", "v": 0.08}])
        self.assertEqual(got["text"], "Improves Lightning Spell Power.")

    def test_a_plain_bonus_is_read_from_its_text(self):
        got = self.run_one("warlock_w01__endpoint__cwn16_construct_memory", self.node("✧ Arcane Mastery", text=["8% increased Spell Power.", "{attribute:irons_spellbooks:spell_power}"]))
        self.assertEqual((got["code"], got["stats"], got["text"]), ("CWN16", [{"attr": "Spell power", "op": "%", "v": 0.08}], "8% increased Spell Power."))

    def test_a_text_with_a_condition_gives_no_plain_bonus(self):
        for text in ["8% increased Spell Power while blocking.", "10% increased Jewel drop chance. +5% chance for an extra Jewel."]:
            got = self.run_one("warlock_w01__endpoint__cwn16_x", self.node("✧ A", text=[text, "{attribute:irons_spellbooks:spell_power}"]))
            self.assertNotIn("stats", got, text)

    def test_things_without_a_name_go_by_their_id(self):
        got = self.run_one("a", self.node("✧ A", text=["+4 blocks with {definition:superior_lib:ultimine}. {effect:m:slow|Slowness} for 2s."]))
        self.assertEqual(got["text"], "+4 blocks with Ultimine. Slowness for 2s.")

    def test_effects_are_found_by_name(self):
        e = [{"kind": "echo"}]
        self.assertEqual(self.run_one("w__endpoint__wk02_spell_echo", self.node("✧ Spell Echo", text=["a", "b"]), {"mandala_spell_echo": e})["effects"], e)

    def test_spell_upgrades_take_their_text_from_the_spell(self):
        spell = {"passive": {"triggers": [{"chance": 0.2}]}, "impacts": [{"action": {"status_effect": {"duration": 2.0}}}]}
        got = self.run_one("rpg_fire_1", self.node("✧ Hot Impact", native="s:fire_1"), names={"spell.s.fire_1.description": "Has {trigger_chance} chance to {effect:a:stun|stun} for {effect_duration} sec. 10%% more {damage}."},
                           extra=[("data/s/spell/fire_1.json", spell)])
        self.assertEqual(got["text"], "Has 20% chance to stun for 2 sec. 10% more X.")
        self.assertEqual(got["code"], "rpg_fire_1")

    def test_known_nodes_small_nodes_and_sockets_are_left_out(self):
        self.assertIsNone(self.run_one("a__endpoint__wn31_critical_hex", self.node("✧ Critical Hex"), listed=["Critical Hex"]))
        for kind in ("minor", "jewel", "start"):
            self.assertIsNone(self.run_one("a", self.node("A", kind=kind)))


class PassiveText(unittest.TestCase):
    def test_increased_is_a_percentage(self):
        self.assertEqual(x.bonus("1% increased Pet Damage."), (0.01, "%"))

    def test_plus_percent_and_plus_flat(self):
        self.assertEqual(x.bonus("+0.5% to Pet Dodge Chance."), (0.005, "+"))
        self.assertEqual(x.bonus("+0.25 to Armor Pierce."), (0.25, "+"))
        self.assertEqual(x.bonus("8%"), (0.08, "%"))

    def test_text_without_a_value(self):
        self.assertIsNone(x.bonus("Projectiles bounce."))


class SkillEffects(unittest.TestCase):
    NAMES = {"effect.a.bleed": "Bleeding", "effect.b.evasion": "Evasion"}

    def run_one(self, ability, templates=None):
        return x.skill_effects(ability, templates or {}, self.NAMES)

    def test_increase_against_an_effect_becomes_a_condition(self):
        got = self.run_one({"modifiers": [{"increase_damage": {"per_level": 0.02}, "melee_hit": True,
                                           "effect": {"id": "a:bleed", "target": "target"}}]})
        self.assertEqual(got, [{"kind": "increased", "v": [0.02, 0.04, 0.06, 0.08, 0.1], "for": "melee", "when": "Target has Bleeding"}])

    def test_multiplier_becomes_more_and_keeps_its_perk(self):
        got = self.run_one({"perks": [{"title": "Double Dealer"}], "modifiers": [{"multiply_damage": 2, "type": "bullet", "perk": "double_dealer"}]})
        self.assertEqual(got[0]["kind"], "more")
        self.assertEqual((got[0]["v"][4], got[0]["for"], got[0]["perk"]), (1.0, "bullet", "Double Dealer"))

    def test_resource_scaling_becomes_a_counter(self):
        got = self.run_one({"values": {"p": 10}, "modifiers": [{"increase_damage": {"base": {"per_level": 0.01}, "resource": "superior_lib:heat", "divide_by": "$p"}, "physical_projectile": True}]})
        self.assertEqual(got[0]["stack"], "Heat")
        self.assertAlmostEqual(got[0]["v"][4], 0.005)

    def test_chance_to_cast_a_spell(self):
        got = self.run_one({"reactions": [{"on": "hit", "critical_hit": True, "cast": "m:shard", "level": "$rank", "chance": {"per_level": 0.05}, "cooldown_ticks": 20}]})
        self.assertEqual(got, [{"kind": "cast", "v": [0.05, 0.1, 0.15, 0.2, 0.25], "spell": "m:shard", "level": [1, 2, 3, 4, 5], "on": "crit", "cooldown": 1.0}])

    def test_templates_are_filled_in_first(self):
        t = {"held_stat": {"parameters": {"amount": {}, "operation": {"default": "addition"}},
                           "reactions": [{"on": "state", "modify_attribute": "maintained", "attribute_id": "m:speed",
                                          "operation": {"template_param": "operation"}, "amount": {"template_param": "amount"}}]}}
        got = self.run_one({"reactions": [{"template": "held_stat", "params": {"amount": 2}}]}, t)
        self.assertEqual(got, [{"kind": "attr", "v": [2] * 5, "attr": "m:speed", "op": "+"}])

    def test_negated_condition_is_worded_as_not(self):
        got = self.run_one({"modifiers": [{"more_damage": 0.5, "not": {"entity": {"state": "grounded"}}}]})
        self.assertEqual(got[0]["when"], "You are in the air")

    def test_a_trigger_that_only_follows_its_own_ability_is_marked(self):
        got = self.run_one({"reactions": [{"on": "hit", "from": "this", "cast": "m:shard", "level": 1}]})
        self.assertEqual((got[0]["linked"], got[0]["v"]), (True, [1] * 5))

    def test_event_conditions_are_kept_on_triggers(self):
        got = self.run_one({"reactions": [{"on": "hit", "cast": "m:shard", "level": 1, "fact": "headshot"}]})
        self.assertEqual(got[0]["when"], "Headshot")

    def test_an_applied_effect_becomes_a_buff(self):
        got = self.run_one({"values": {"cap": [1, 2, 3, 4, 5]}, "reactions": [{"on": "hit", "chance": {"per_level": 0.05}, "actions": [
            {"add_effect": "b:evasion", "target": "self", "duration_ticks": {"per_level": 20}, "max_stacks": "$cap"}]}]})
        self.assertEqual(got, [{"kind": "buff", "effect": "b:evasion", "name": "Evasion", "v": [0.05, 0.1, 0.15, 0.2, 0.25], "on": "hit", "self": True,
                                "stacks": [1] * 5, "max": [1, 2, 3, 4, 5], "seconds": [1, 2, 3, 4, 5], "mode": "stack"}])

    def test_a_refreshed_level_is_not_stacked(self):
        got = self.run_one({"reactions": [{"on": "melee_hit", "add_effect": "a:bleed", "mode": "refresh", "level": [1, 2, 3, 4, 5], "duration_ticks": 40}]})
        self.assertEqual((got[0]["stacks"], got[0]["max"], got[0].get("self")), ([1, 2, 3, 4, 5], [1, 2, 3, 4, 5], None))

    def test_a_random_effect_of_a_group_shares_the_chance(self):
        x.GROUPS["g:pain"] = ["a:bleed", "b:evasion"]
        got = self.run_one({"reactions": [{"on": "hit", "add_effect": {"group": "g:pain"}, "random_count": 1, "duration_ticks": 20}]})
        self.assertEqual([(e["effect"], e["v"][0]) for e in got], [("a:bleed", 0.5), ("b:evasion", 0.5)])

    def test_taking_an_effect_away_is_no_buff(self):
        self.assertEqual(self.run_one({"reactions": [{"on": "end", "add_effect": "a:bleed", "mode": "consume_all"}]}), [])

    def test_an_activated_ability_uses_its_own_cooldown(self):
        got = self.run_one({"cooldown_ticks": "$wait", "values": {"wait": 600}, "on_start": {"actions": [
            {"add_effect": "b:evasion", "target": "self", "duration_ticks": 200, "mode": "apply"}]}})
        self.assertEqual((got[0]["on"], got[0]["cooldown"]), ("use", 30))

    def test_a_family_cast_names_the_library_spell(self):
        got = self.run_one({"reactions": [{"on": "hit", "chance": 0.5, "cast": {"family": "shackles", "school": "event"}, "level": 1},
                                          {"on": "hit", "chance": 0.5, "cast": {"family": "pillar", "school": "irons_spellbooks:blood"}, "level": 1}]})
        self.assertEqual([e["spell"] for e in got], ["superior_lib:{school}_shackles", "superior_lib:blood_pillar"])

    def test_a_chosen_cast_depends_on_the_choice(self):
        got = self.run_one({"reactions": [{"on": "hit", "chance": 0.5, "cast": {"choice": 1, "spells": {"holy": "m:h", "fire": "m:f"}}, "level": 1}]})
        self.assertEqual([(e["spell"], e["when"]) for e in got], [("m:h", "Choice: Holy"), ("m:f", "Choice: Fire")])

    def test_a_repeated_cast_is_an_echo_of_spells(self):
        got = self.run_one({"reactions": [{"on": "cast", "action_chance": 0.5, "delivery": "event_replay", "cast": "event"}]})
        self.assertEqual(got, [{"kind": "echo", "v": [0.5] * 5, "for": "spell", "on": "cast"}])

    def test_damage_from_the_hit_or_the_weapon(self):
        got = self.run_one({"reactions": [
            {"on": "hit", "cooldown_ticks": 20, "chance": 0.5, "actions": [{"damage": "direct", "amount": {"fact": "accepted_damage", "scale": 0.4}}]},
            {"on": "melee_hit", "damage": "direct", "amount": {"fact": "held_weapon_damage", "base": {"per_level": 0.1}}}]})
        self.assertEqual(got[0], {"kind": "echo", "v": [0.5] * 5, "share": [0.4] * 5, "on": "hit", "cooldown": 1})
        self.assertEqual(got[1], {"kind": "strike", "v": [1] * 5, "share": [0.1, 0.2, 0.3, 0.4, 0.5], "on": "melee_hit"})

    def test_effects_without_a_readable_value_are_left_out(self):
        self.assertEqual(self.run_one({"modifiers": [{"increase_damage": {"fact": "random_unit"}}]}), [])


class Wording(unittest.TestCase):
    def test_conditions_that_are_always_true_are_dropped(self):
        self.assertEqual(x.tidy(["Target is alive", "Primed hit"]), "Primed hit")
        self.assertEqual(x.tidy(["Target is alive"]), "")

    def test_repeated_conditions_are_said_once(self):
        self.assertEqual(x.tidy(["From the ability", "From the ability or From the ability"]), "From the ability")

    def test_file_jargon_is_reworded(self):
        self.assertEqual(x.tidy(["Target has Curses"]), "Target is cursed")
        self.assertEqual(x.tidy(["Target health fraction in range"]), "Target is in the right health range")
        self.assertEqual(x.tidy(["Target has Bleeding", "You are type", "Not: target is boss"]), "Target has Bleeding, Right kind of target, Target is not a boss")


class CoreStats(unittest.TestCase):
    def test_each_effect_becomes_one_row(self):
        got = x.core_stats({"attributes": [{"attribute": "superior_lib:generic.strength", "effects": [
            {"target": "attributeslib:crit_damage", "every": 15, "amount": 0.05, "operation": "multiply_base"}]}]})
        self.assertEqual(got, [["Strength", "Critical damage", 15, 0.05, "%"]])


class Names(unittest.TestCase):
    def test_empty_slot_labels_lose_their_wrapping(self):
        self.assertEqual(x.slot_name("Empty Pommel Slot"), "Pommel")
        self.assertEqual(x.slot_name("Crossbow-attachments"), "Crossbow attachments")
        self.assertEqual(x.slot_name("Barrel"), "Barrel")

    def test_material_placeholder_is_removed(self):
        self.assertEqual(x.part_name("shuriken", "[translation.[material.translation]]Shuriken"), "Shuriken")

    def test_part_without_a_name_uses_its_id(self):
        self.assertEqual(x.part_name("firearm_body_double_chamber", None), "Double chamber body")
        self.assertEqual(x.part_name("firearm_barrel_scatter", None), "Scatter barrel")
        self.assertEqual(x.part_name("handle_twin", None), "Handle twin")


class FakePack:
    """Files in the order the real pack reads them: later ones win."""
    def __init__(self, *files):
        self.files, self.names = files, {}

    def read(self, pattern):
        return [(n, d) for n, d in self.files if x.re.match(pattern, n)]


class Affixes(unittest.TestCase):
    WINDY = {"type": "apotheosis:attribute", "attribute": "minecraft:generic.movement_speed", "operation": "ADDITION",
             "values": {"rare": {"min": 1, "steps": 1, "step": 1}}, "types": ["boots"]}
    OFF = {"conditions": [{"type": "forge:false"}]}

    def ids(self, *files):
        return [a["id"] for a in x.affixes(FakePack(*files))]

    def test_an_affix_switched_off_by_a_later_file_is_left_out(self):
        n = "data/apotheosis/affixes/armor/attribute/windy.json"
        self.assertEqual(self.ids((n, self.WINDY)), ["apotheosis:armor/attribute/windy"])
        self.assertEqual(self.ids((n, self.WINDY), (n, self.OFF)), [])

    def test_affixes_the_pack_never_rolls_are_left_out(self):
        self.assertEqual(self.ids(("data/a/affixes/x.json", self.WINDY), ("data/a/affixes/y.json", self.WINDY),
                                  ("data/superior_equipment/orb_progression.json", {"excluded_affixes": ["a:x"]})), ["a:y"])


class Hands(unittest.TestCase):
    TYPES = ("data/superior_miapi/superior_miapi/modular_weapon_types/weapon_types.json",
             [{"id": "m:katana", "two_handed": True}, {"id": "m:rapier", "two_handed": False}, {"id": "m:bow_mini", "two_handed": True}])

    def test_parts_of_two_handed_melee_weapons_are_marked(self):
        found = x.two_handed_parts(FakePack(self.TYPES), {"blade_katana": {"context": {"weapon_type": "m:katana"}},
                                                         "blade_rapier": {"context": {"weapon_type": "m:rapier"}},
                                                         "bow_arms_mini": {"context": {"weapon_type": "m:bow_mini"}}, "guard": {}})
        self.assertEqual(found, {"blade_katana"})


class Elixirs(unittest.TestCase):
    def test_a_stat_for_a_while(self):
        d = {"active_ticks": {"start": 100, "end": 200}, "template": "attribute_modifier",
             "params": {"attribute_id": "attributeslib:crit_chance", "amount": {"start": 1, "end": 3}, "operation": "multiply_total"}}
        self.assertEqual(x.elixir(d), {"seconds": [5, 10], "cooldown": 30, "stats": [{"attr": "Critical chance", "op": "x", "v": [1, 3]}]})

    def test_an_effect_and_a_share_of_mana(self):
        d = {"active_ticks": 300, "owned_effects": [{"id": "superior_lib:fire_affinity", "level": {"start": 1, "end": 5}}]}
        self.assertEqual(x.elixir(d), {"seconds": [15, 15], "cooldown": 45, "effects": [["superior_lib:fire_affinity", [1, 5]]]})
        d = {"cooldown_ticks": 1200, "template": "restore_resource_percent", "params": {"pool": "mana", "amount": {"start": 0.15, "end": 0.35}}}
        self.assertEqual(x.elixir(d), {"cooldown": 60, "mana": [0.15, 0.35]})

    def test_what_cannot_be_counted_says_why(self):
        self.assertIn("why", x.elixir({"active_ticks": 300, "imbued_trigger": "swing", "uses": {"start": 1, "end": 3}}))


class Strikes(unittest.TestCase):
    """Attacks of the spell engine, which deal a share of the weapon's damage."""
    def test_every_attack_adds_its_own_bonus(self):
        two = {"deliver": {"type": "MELEE", "melee": {"attacks": [{"damage_bonus": -0.25}, {"damage_bonus": -0.05}]}}}
        self.assertEqual(x.strike(two), {"kind": "strike", "formula": {"weapon": 0.85, "times": 2}})
        # More strikes of one attack only reach other targets.
        one = {"deliver": {"type": "MELEE", "melee": {"attacks": [{"additional_strikes": 4, "additional_hits_on_same_target": False}]}},
               "impacts": [{"action": {"type": "DAMAGE", "damage": {"spell_power_coefficient": 0}}}]}
        self.assertEqual(x.strike(one), {"kind": "strike", "formula": {"weapon": 1.0, "times": 1}})

    def test_without_attacks_the_impact_deals_the_damage(self):
        self.assertEqual(x.strike({"impacts": [{"action": {"type": "DAMAGE", "damage": {"spell_power_coefficient": 1.5}}}]}),
                         {"kind": "strike", "formula": {"weapon": 1.5, "times": 1}})
        self.assertEqual(x.strike({"impacts": [{"action": {"type": "DAMAGE", "damage": {}}}]}), {"kind": "strike", "formula": {"weapon": 1.0, "times": 1}})
        self.assertIsNone(x.strike({"impacts": [{"action": {"type": "HEAL"}}]}))


class Events(unittest.TestCase):
    """What sets an effect off must not be read as something broader."""
    def one(self, **reaction):
        got = x.skill_effects({"reactions": [{"cast": "a:b", **reaction}]}, {}, {})
        self.assertEqual(len(got), 1)
        return got[0]

    def test_damage_taken_is_not_damage_dealt(self):
        self.assertEqual(self.one(on="hit", side="taken")["when"], "Hit by an enemy")

    def test_a_hit_of_one_kind_is_that_event(self):
        self.assertEqual(self.one(on="hit", damage_method="melee")["on"], "melee_hit")
        self.assertEqual(self.one(on="hit", damage_method="spell")["on"], "spell_hit")
        self.assertEqual(self.one(on="hit", has_projectile=True)["on"], "projectile_hit")
        self.assertEqual(self.one(on="hit", damage_method="melee", critical_hit=True)["on"], "crit")

    def test_once_per_cast_counts_casts(self):
        self.assertEqual(self.one(on="spell_hit", once={"per": "cast"})["on"], "cast")
        self.assertEqual(self.one(on="hit", once={"per": "cast"})["on"], "attack")

    def test_only_some_spells_can_set_it_off(self):
        e = self.one(on="spell_hit", spell="irons_spellbooks:sunbeam", cooldown_ticks=20)
        self.assertEqual(e["by"], ["irons_spellbooks:sunbeam"])
        self.assertNotIn("linked", e)
        self.assertEqual(self.one(on="cast", spell_match={"school": "irons_spellbooks:holy"})["by"], ["school:holy"])

    def test_something_that_must_be_active_is_a_condition(self):
        self.assertEqual(self.one(on="spell_hit", active={"of": "window", "id": "superior_skills:avatar_of_cinders_active"})["when"],
                         "During Avatar of Cinders")
        self.assertEqual(self.one(on="melee_hit", swing_cycle="last")["when"], "Final swing")

    def test_a_companions_event_is_not_the_players(self):
        self.assertEqual(self.one(on="death", event_entity="owned")["when"], "Attack by a companion")

    def test_an_action_can_need_a_rank(self):
        self.assertEqual(self.one(on="hit", chance=0.5, min_rank=3)["v"], [0, 0, 0.5, 0.5, 0.5])

    def test_the_class_weapon_can_be_needed(self):
        self.assertTrue(self.one(on="hit", item_match={"slot": "main", "module": "blade_whip"})["weapon"])


class Uses(unittest.TestCase):
    def test_an_ability_with_a_cooldown_says_how_often_it_can_be_used(self):
        ability = {"values": {"cd": [400, 400, 300, 300, 200]}, "cooldown_ticks": "$cd"}
        self.assertEqual(x.uses(ability), {"kind": "use", "cooldown": [20.0, 20.0, 15.0, 15.0, 10.0]})
        self.assertEqual(x.uses({"cooldown_ticks": 100}), {"kind": "use", "cooldown": 5.0})
        self.assertIsNone(x.uses({}))


class Curios(unittest.TestCase):
    def test_slot_tags_inside_other_tags_and_scripts_count(self):
        pack = FakePack(
            ("data/curios/tags/items/belt.json", {"values": [{"id": "#artifacts:slot/belt", "required": False}, "a:sash"]}),
            ("data/artifacts/tags/items/slot/belt.json", {"values": ["artifacts:crystal_heart"]}),
            ("data/curios/tags/items/waist.json", {"values": ["a:cord"]}))
        script = "let tags = {\n 'curios:belt': ['kubejs:rope', // 'kubejs:gone'\n '#a:none'],\n 'forge:tools': ['a:hammer'],\n}"
        got = x.worn_in(x.item_tags(pack), x.script_tags(script), {"waist": "belt"})
        self.assertEqual(got, {"artifacts:crystal_heart": ["belt"], "a:sash": ["belt"], "a:cord": ["belt"], "kubejs:rope": ["belt"]})

    def test_a_tag_that_replaces_drops_what_came_before(self):
        n = "data/curios/tags/items/ring.json"
        pack = FakePack((n, {"values": ["a:old"]}), (n, {"replace": True, "values": ["a:new"]}))
        self.assertEqual(x.worn_in(x.item_tags(pack), {}, {}), {"a:new": ["ring"]})

    def test_a_recipe_for_a_missing_mod_is_no_source(self):
        needs = lambda mod: {"conditions": [{"type": "forge:mod_loaded", "modid": mod}], "type": "minecraft:crafting_shaped", "result": {"item": "a:" + mod}}
        pack = FakePack(("data/a/recipes/one.json", needs("here")), ("data/a/recipes/two.json", needs("gone")))
        self.assertEqual(x.item_sources(pack, {"here"}), {"a:here": ["Crafting"]})

    def test_mod_names_are_found_in_any_order(self):
        toml = '[[dependencies.tide]]\n modId = "forge"\n[[mods]]\n displayName = "Tide"\n modId = "tide" # "x"\n[[mods]]\nmodId=\'plain\'\n[[dependencies.plain]]\nmodId="minecraft"'
        self.assertEqual(x.mod_names(toml), {"tide": "Tide", "plain": "plain"})

    def test_conditions_can_be_combined(self):
        loaded = lambda m: {"type": "forge:mod_loaded", "modid": m}
        ok = lambda c: x.allowed({"conditions": [c]}, {"here"})
        self.assertTrue(ok({"type": "forge:not", "value": loaded("gone")}))
        self.assertTrue(ok({"type": "forge:or", "values": [loaded("gone"), loaded("here")]}))
        self.assertFalse(ok({"type": "forge:and", "values": [loaded("gone"), loaded("here")]}))
        self.assertFalse(ok({"type": "forge:false"}))
        self.assertTrue(x.allowed({}, set()))

    def test_loot_tables_say_where_an_item_is_found(self):
        entry = lambda **e: {"pools": [{"entries": [e]}]}
        pack = FakePack(
            ("data/a/loot_tables/chests/old_mill.json", entry(type="minecraft:item", name="a:hat")),
            ("data/a/loot_tables/hats.json", entry(type="minecraft:item", name="a:hat")),
            ("data/a/loot_tables/entities/mimic.json", entry(type="minecraft:loot_table", name="a:hats")),
            ("data/a/loot_tables/blocks/hat_stand.json", entry(type="minecraft:item", name="a:hat")))
        self.assertEqual(x.item_sources(pack, set()), {"a:hat": ["Dropped by Mimic", "Found in chests: Old Mill"]})

    def test_boss_rewards_are_read_from_the_pack_script(self):
        script = '''
    "m:stone_king": {
      "vulnerability": {"any_of": [{ "type": "acquire_item", "item": "a:key" }]},
      "drops": [
        { "item": "a:crown", "chance": 1 },
        // { "item": "a:old", "chance": 1 },
        {
          "item": "a:shop_only",
          "chance": 0,
          "shop_price": 300
        }
      ]
    },'''
        self.assertEqual(x.boss_drops(script), {"a:crown": ["Dropped by Stone King"]})

    def test_altar_and_filling_recipes_in_scripts_are_sources(self):
        script = 'event.recipes.create.filling("a:one", [])\n  .altar("a:x")\n .itemOutput("a:two")\n //.itemOutput("a:three")'
        self.assertEqual(x.script_recipes(script), {"a:one": ["Crafting"], "a:two": ["Summoning altar"]})

    def test_tooltips_keep_the_games_words(self):
        script = "event.addAdvanced(`kubejs:ring`, (item, advanced, text) => {\n text.add(1, Text.yellow(` `))\n text.add(2, [Text.of(`Phalanx:`).green(), Text.of(` 10% chance`).gray()])\n})\nevent.addAdvanced('a:b', () => {})"
        self.assertEqual(x.script_tooltip(script, "kubejs:ring"), "Phalanx: 10% chance")
        self.assertEqual(x.script_tooltip(script, "kubejs:other"), "")

    def test_an_artifact_shows_the_lines_for_the_games_own_settings(self):
        names = {"artifacts.tooltip.item.hat.lure.single_level": "One level", "artifacts.tooltip.item.hat.lure.multiple_levels": "%s levels",
                 "artifacts.tooltip.item.hat.keymapping": "Press %s", "artifacts.tooltip.item.hatter": "Other"}
        self.assertEqual(x.item_text("artifacts:hat", names, ""), "One level")

    def test_a_description_in_several_parts_is_joined(self):
        names = {"item.t.gauge.desc_0": "Shows heat", "item.t.gauge.desc_1": "Not rain", "item.t.gauge": "Gauge"}
        self.assertEqual(x.item_text("t:gauge", names, ""), "Shows heat\nNot rain")


if __name__ == "__main__":
    unittest.main()

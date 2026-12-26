"""Reads weapon parts, spell damage, affixes, enchantments, skill effects and passives from the
pack and writes them to content/data/builder/. It only reads the pack.

    python -B tools/extract_builder.py "D:/MC/Instances/SUPERIOR - RPG (1)"

A value that can't be read for certain is left out, never guessed.
"""
import base64
import collections
import glob
import io
import json
import os
import re
import struct
import sys
import unicodedata
import zipfile

RANKS = 5
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "content", "data", "builder")
WEAPON_ROOTS = re.compile(r"^(handle_|handheld_handle|bow_handle_|crossbow_stock_|shuriken$|firearm_body_|quarterstaff|walking_stick|staff)")


# ---------- values by rank ----------
def rank_values(expr, values, unlocks=None):
    """The value at ranks 1 to 5, or None when it depends on something that isn't the rank."""
    if isinstance(expr, bool) or expr is None:
        return None
    if isinstance(expr, (int, float)):
        return [expr] * RANKS
    if isinstance(expr, str):
        if expr == "$rank":
            return list(range(1, RANKS + 1))
        name = expr[1:]
        return rank_values(values[name], values, unlocks) if expr.startswith("$") and name in values else None
    if isinstance(expr, list):
        if not expr or not all(isinstance(v, (int, float)) for v in expr):
            return None
        return (expr + [expr[-1]] * RANKS)[:RANKS]
    if isinstance(expr, dict) and set(expr) <= {"first", "per_level", "from_perk", "inactive", "maximum"} and {"first", "per_level"} & set(expr):
        start = (unlocks or {}).get(expr["from_perk"], 1) if "from_perk" in expr else 1
        step = expr.get("per_level", 0)
        first = expr.get("first", step)
        out = [round(first + step * (r - start), 6) if r >= start else expr.get("inactive", 0) for r in range(1, RANKS + 1)]
        return [min(v, expr["maximum"]) for v in out] if "maximum" in expr else out
    return None


def step_range(v):
    """Lowest and highest roll of an affix value."""
    if isinstance(v, (int, float)):
        return [v, v]
    return [round(v["min"], 4), round(v["min"] + v.get("steps", 0) * v.get("step", 0), 4)]


def bonus(text):
    """`8% increased X` and `8%` are percentages, `+2 to X` and `+5% to X` are added."""
    m = re.match(r"^(\+)?(-?[\d.]+)(%)?(?=\s|$)", text.strip())
    if not m:
        return None
    value = float(m[2]) / (100 if m[3] else 1)
    return (round(value, 6), "+" if m[1] else "%") if m[1] or m[3] else None


# ---------- pack structure ----------
def overlay(base, ext):
    """Applies a module extension in place."""
    for key in ext.get("remove", []):
        base.pop(key, None)
    base.update(ext.get("replace", {}))


def slot_counts(files, remaps, given):
    """Curio slots a player starts with. Several mods can define one slot: the largest size counts."""
    merged = {r["from"] for r in remaps}
    sizes = {}
    for slot, d in files:
        sizes.setdefault(slot, [])
        if "size" in d:
            sizes[slot].append(d["size"])
    return {s: (max(v) if v else 1) if s in given else 0 for s, v in sizes.items() if s not in merged}


def enchant_levels(cfg):
    out, name = {}, None
    for line in cfg.splitlines():
        if m := re.match(r'^"?([\w.-]+:[\w./-]+)"?\s*\{', line):
            name = m[1]
        elif name and (m := re.match(r'\s*I:"Max Level"=(\d+)', line)):
            out[name] = int(m[1])
    return out


# ---------- spell damage from compiled classes ----------
def _lin(**k):
    return {"add": 0, "power": 0, "level": 0, "weapon": 0, **k}


def _const(v):
    return isinstance(v, dict) and not any(v[k] for k in v if k != "add")


def _simulate(ops, on_call=None):
    """Follows straight-line code and returns the result as add + power·P + level·L + weapon·W."""
    stack, local = [], {}
    try:
        for op in ops:
            k = op[0]
            if k == "num":
                stack.append(_lin(add=op[1]))
            elif k == "load":
                stack.append(local.get(op[1]) if len(op) > 1 else None)
            elif k == "level":
                stack.append(_lin(level=1))
            elif k == "store":
                local[op[1]] = stack.pop()
            elif k == "str":
                stack.append(op[1])
            elif k == "cast":
                pass
            elif k == "dup":
                stack.append(stack[-1])
            elif k == "pop":
                stack.pop()
            elif k == "newarray":
                stack[-1] = []
            elif k == "astore":
                v, _, arr = stack.pop(), stack.pop(), stack.pop()
                arr.append(v)
            elif k in "+-*/":
                b, a = stack.pop(), stack.pop()
                if k in "+-":
                    stack.append({n: a[n] + (b[n] if k == "+" else -b[n]) for n in a})
                elif k == "*" and (_const(a) or _const(b)):
                    c, v = (a, b) if _const(a) else (b, a)
                    stack.append({n: v[n] * c["add"] for n in v})
                elif k == "/" and _const(b) and b["add"]:
                    stack.append({n: v / b["add"] for n, v in a.items()})
                else:
                    return None
            elif k == "inv":
                _, name, argc, ret, static = op
                args = [stack.pop() for _ in range(argc)][::-1]
                if not static:
                    stack.pop()
                if on_call and (hit := on_call(name, args)) is not None:
                    return hit
                if name == "getSpellPower":
                    stack.append(_lin(power=1))
                elif name == "getWeaponDamage":
                    stack.append(_lin(weapon=1))
                elif name == "stringTruncation":
                    stack.append(args[0])
                elif ret != "V":
                    stack.append(None)
            elif k == "ret":
                return stack.pop() if on_call is None else None
            else:
                return None
    except (IndexError, TypeError, KeyError, AttributeError):
        return None
    return None


def damage_formula(ops):
    got = _simulate(ops)
    return got if isinstance(got, dict) and (got["power"] or got["add"] or got["weapon"]) else None


def shown_damage(ops):
    """Some spells only state their damage in the tooltip."""
    def call(name, args):
        for i, a in enumerate(args):
            if isinstance(a, str) and re.search(r"\.(aoe_)?damage$", a) and i + 1 < len(args) and isinstance(args[i + 1], list):
                v = args[i + 1][0] if args[i + 1] else None
                if isinstance(v, dict):
                    return v
        return None
    return _simulate(ops, call)


OBJECT = object()  # some value that exists but is not a number
YES = {"m_22171_"}  # the caster has the attribute
NO = {"hasLunaThreshold", "m_204117_"}  # special weapons and items


def _run(cls, steps, local, depth=0, shown=None):
    """Runs a method on symbols. Takes the branch where the caster exists; anything else unknown stops it.
    `shown` collects the damage numbers a tooltip mentions."""
    stack, at, count = [], 0, 0
    number = lambda v: isinstance(v, dict)
    while at < len(steps) and count < 400:
        op, count = steps[at], count + 1
        k, at = op[0], at + 1
        if k == "num":
            stack.append(_lin(add=op[1]))
        elif k == "level":
            stack.append(_lin(level=1))
        elif k == "load":
            stack.append(local.get(op[1], OBJECT) if len(op) > 1 else OBJECT)
        elif k in ("field", "str"):
            stack.append(op[1])
        elif k == "this":
            value = cls.numbers().get(op[1]) if hasattr(cls, "numbers") else None
            stack[-1] = OBJECT if value is None else _lin(add=value)
        elif k == "store":
            local[op[1]] = stack.pop()
        elif k == "cast":
            pass
        elif k == "dup":
            stack.append(stack[-1])
        elif k == "pop":
            stack.pop()
        elif k == "newarray":
            stack[-1] = []
        elif k == "astore":
            v, _, array = stack.pop(), stack.pop(), stack.pop()
            array.append(v)
        elif k in ("ifzero", "ifset"):
            v = stack.pop()
            if v not in (True, False):
                return None
            at = op[1] if (k == "ifset") == v else at
        elif k == "neg":
            stack[-1] = {n: -v for n, v in stack[-1].items()}
        elif k in "+-*/":
            b, a = stack.pop(), stack.pop()
            if not (number(a) and number(b)):
                return None
            names = {*a, *b}
            if k in "+-":
                stack.append({n: a.get(n, 0) + (1 if k == "+" else -1) * b.get(n, 0) for n in names})
            elif k == "*" and (_const(a) or _const(b)):
                c, v = (a, b) if _const(a) else (b, a)
                stack.append({n: v[n] * c["add"] for n in v})
            elif k == "/" and _const(b) and b["add"]:
                stack.append({n: v / b["add"] for n, v in a.items()})
            else:
                return None
        elif k == "goto":
            at = op[1]
        elif k in ("ifnull", "ifnonnull"):
            stack.pop()
            at = op[1] if k == "ifnonnull" else at
        elif k == "inv":
            _, name, argc, ret, static = op[:5]
            args = [stack.pop() for _ in range(argc)][::-1]
            target = OBJECT if static else stack.pop()
            own = [m for m in cls.methods if m[0] == name and _descriptor(m[1])[0] == argc]
            if shown is not None:
                for key, values in zip(args, args[1:]):
                    if isinstance(key, str) and key.endswith("damage") and isinstance(values, list) and values and number(values[0]):
                        shown.setdefault(key.split(".")[-1], values[0])
            if name == "getSpellPower":
                stack.append(_lin(power=1))
            elif name in YES or name in NO:
                stack.append(name in YES)
            elif name == "m_44914_":  # level of Fire Aspect
                stack.append(_lin())
            elif name in ("m_21133_", "getPowerFor"):  # other attributes start at 1
                stack.append(_lin(weapon=1) if "f_22281_" in args else _lin(add=1))
            elif name == "applySupportedDamage" and number(args[0]):
                stack.append(args[0])
            elif name == "getEntityPowerMultiplier":
                stack.append(_lin(mult=1))
            elif name == "getWeaponDamage":
                stack.append(_lin(weapon=1))
            elif name in ("m_22135_", "m_21172_") and "f_22281_" in (args[:1] + [target]):
                stack.append(_lin(weapon=1))
            elif name == "m_21051_" and args and args[0] == "f_22281_":
                stack.append("f_22281_")
            elif name == "max" and all(map(number, args)) and any(_const(a) and a["add"] <= 1 for a in args):
                stack.append(next((a for a in args if not _const(a)), args[0]))
            elif name in ("floatValue", "doubleValue", "round", "stringTruncation", "ceil", "floor", "valueOf", "format1f", "format2f") and (args or number(target)):
                stack.append(args[0] if args else target)
            elif own and depth < 4:
                slots = {0: OBJECT}
                kinds = re.findall(r"\[*(?:L[^;]+;|[BCDFIJSZ])", own[0][1].split(")")[0])
                slot = 0 if static else 1
                for a, kind in zip(args, kinds):
                    slots[slot] = a
                    slot += 2 if kind in "DJ" else 1
                got = _run(cls, cls.ops(cls.methods[own[0]], jumps=True), slots, depth + 1)
                if ret in "FDI" and got is None:
                    return None
                if ret != "V":
                    stack.append(got)
            elif ret in "FDIJ" and ret:
                return None
            elif ret != "V":
                stack.append(OBJECT)
        elif k == "ret":
            return stack.pop() if stack else None
        else:
            return None
    return None


def _level_slot(desc):
    slot = 1
    for kind in re.findall(r"\[*(?:L[^;]+;|[BCDFIJSZ])", desc.split(")")[0]):
        if kind == "I":
            return slot
        slot += 2 if kind in "DJ" else 1
    return None


def method_formula(cls, name):
    """The damage formula one method returns, or None when it isn't a plain sum."""
    for (n, desc), code in cls.methods.items():
        if n == name and desc[-1] in "FDI" and (slot := _level_slot(desc)):
            try:
                got = _run(cls, cls.ops(code, jumps=True), {0: OBJECT, slot: _lin(level=1)})
            except (IndexError, TypeError, KeyError, AttributeError):
                got = None
            if isinstance(got, dict) and any(got.values()):
                return {k: round(v, 5) for k, v in got.items() if k != "mult" or v}
    return None


def tooltip_damage(cls):
    """The damage numbers in a spell's tooltip, by their label."""
    shown = {}
    for (n, desc), code in cls.methods.items():
        if n == "getUniqueInfo" and (slot := _level_slot(desc)):
            try:
                _run(cls, cls.ops(code, jumps=True), {0: OBJECT, slot: _lin(level=1)}, shown=shown)
            except (IndexError, TypeError, KeyError, AttributeError):
                pass
    return {k: {a: round(b, 5) for a, b in v.items() if a != "mult" or b} for k, v in shown.items() if any(v.values())}


def damage_methods(cls):
    """Every damage number a spell class works out, by method name."""
    skip = ("Source", "Text", "UI", "Percent", "Cap", "Multiplier", "Stored", "Bonus", "Type")
    names = sorted({n for n, _ in cls.methods if "amage" in n and not any(w in n for w in skip)})
    return {n: f for n in names if (f := method_formula(cls, n))}


def _descriptor(d):
    args, ret = d[1:].split(")")
    return len(re.findall(r"\[*(?:L[^;]+;|[BCDFIJSZ])", args)), ret


class ClassFile:
    def __init__(self, b):
        self.b, p = b, 8
        n = struct.unpack(">H", b[p:p + 2])[0]
        p += 2
        cp, i = [None] * n, 1
        while i < n:
            t = b[p]
            p += 1
            if t == 1:
                size = struct.unpack(">H", b[p:p + 2])[0]
                cp[i] = b[p + 2:p + 2 + size].decode("utf8", "replace")
                p += 2 + size
            elif t in (3, 4):
                cp[i] = ("num", struct.unpack(">i" if t == 3 else ">f", b[p:p + 4])[0])
                p += 4
            elif t in (5, 6):
                cp[i] = ("num", struct.unpack(">q" if t == 5 else ">d", b[p:p + 8])[0])
                p += 8
                i += 1
            elif t in (7, 8, 16, 19, 20):
                cp[i] = ("ref", struct.unpack(">H", b[p:p + 2])[0], t)
                p += 2
            elif t == 15:
                p += 3
            else:
                cp[i] = ("pair", *struct.unpack(">HH", b[p:p + 4]))
                p += 4
            i += 1
        self.cp = cp
        self.parent = self._class(struct.unpack(">H", b[p + 4:p + 6])[0])
        p += 6
        p += 2 + 2 * struct.unpack(">H", b[p:p + 2])[0]
        self.methods = {}
        for kind in range(2):
            count = struct.unpack(">H", b[p:p + 2])[0]
            p += 2
            for _ in range(count):
                _, name, desc, attrs = struct.unpack(">HHHH", b[p:p + 8])
                p += 8
                for _ in range(attrs):
                    a, size = struct.unpack(">HI", b[p:p + 6])
                    p += 6
                    if kind and cp[a] == "Code":
                        length = struct.unpack(">I", b[p + 4:p + 8])[0]
                        self.methods[(cp[name], cp[desc])] = b[p + 8:p + 8 + length]
                    p += size

    def _class(self, i):
        return self.cp[self.cp[i][1]] if i and self.cp[i] else None

    def strings(self):
        return [self.cp[c[1]] for c in self.cp if isinstance(c, tuple) and c[0] == "ref" and c[2] == 8]

    def numbers(self):
        """Fields the constructor sets to a plain number."""
        out = {}
        for (name, _), code in self.methods.items():
            if name == "<init>":
                ops = self.ops(code)
                out.update({b[1]: a[1] for a, b in zip(ops, ops[1:]) if a[0] == "num" and b[0] == "putfield"})
        return out

    def ops(self, code, level_slot=None, jumps=False):
        """The steps of a method. With `jumps`, branches and field names are kept too."""
        cp, out, i, starts = self.cp, [], 0, {}
        wide = {16: 1, 17: 2, 18: 1, 19: 2, 20: 2, 132: 2, 185: 4, 186: 4, 187: 2, 188: 1, 189: 2, 192: 2, 193: 2, 197: 3, 200: 4, 201: 4}
        while i < len(code):
            x = code[i]
            if x in (170, 171, 196):
                return out + [("?",)]
            starts[i], begin = len(out), i
            size = wide.get(x, 1 if 21 <= x <= 25 or 54 <= x <= 58 else 2 if 153 <= x <= 168 or 178 <= x <= 184 or x in (198, 199) else 0)
            arg = int.from_bytes(code[i + 1:i + 1 + min(size, 2)], "big") if size else 0
            i += 1 + size
            if jumps and x in (167, 198, 199):
                out.append(({167: "goto", 198: "ifnull", 199: "ifnonnull"}[x], begin + (arg - 65536 if arg > 32767 else arg)))
            elif jumps and x in (153, 154):
                out.append(({153: "ifzero", 154: "ifset"}[x], begin + (arg - 65536 if arg > 32767 else arg)))
            elif jumps and x == 180:
                out.append(("this", cp[cp[cp[arg][2]][1]]))
            elif jumps and x == 178:
                out.append(("field", cp[cp[cp[arg][2]][1]]))
            elif jumps and 116 <= x <= 119:
                out.append(("neg",))
            elif 2 <= x <= 8:
                out.append(("num", x - 3))
            elif 9 <= x <= 15:
                out.append(("num", [0, 1, 0, 1, 2, 0, 1][x - 9]))
            elif x == 16:
                out.append(("num", arg - 256 if arg > 127 else arg))
            elif x == 17:
                out.append(("num", arg - 65536 if arg > 32767 else arg))
            elif x in (18, 19, 20):
                c = cp[arg]
                out.append(c if c[0] == "num" else ("str", cp[c[1]]) if c[2] == 8 else ("load",))
            elif x == 1:
                out.append(("load",))
            elif 21 <= x <= 25 or 26 <= x <= 45:
                kind, slot = (x - 21, arg) if x <= 25 else divmod(x - 26, 4)
                out.append(("level",) if kind == 0 and slot == level_slot else ("load", slot))
            elif 54 <= x <= 58 or 59 <= x <= 78:
                out.append(("store", arg if x <= 58 else (x - 59) % 4))
            elif x in (96, 97, 98, 99):
                out.append(("+",))
            elif x in (100, 101, 102, 103):
                out.append(("-",))
            elif x in (104, 105, 106, 107):
                out.append(("*",))
            elif x in (110, 111):
                out.append(("/",))
            elif x in (133, 134, 135, 137, 138, 140, 141, 144, 192) or jumps and x in (136, 139, 142, 143):
                out.append(("cast",))
            elif x == 89:
                out.append(("dup",))
            elif x == 87:
                out.append(("pop",))
            elif x == 189:
                out.append(("newarray",))
            elif x == 83:
                out.append(("astore",))
            elif 172 <= x <= 177:
                out.append(("ret",))
            elif x in (178, 180):
                if x == 180:
                    out.append(("pop",))
                out.append(("load",))
            elif x == 181:
                out.append(("putfield", cp[cp[cp[arg][2]][1]]))
            elif 182 <= x <= 185:
                pair = cp[cp[arg][2]]
                argc, ret = _descriptor(cp[pair[2]])
                out.append(("inv", cp[pair[1]], argc, ret, x == 184))
            else:
                out.append(("?",))
        if jumps:
            out = [(o[0], starts[o[1]]) if o[0] in ("goto", "ifnull", "ifnonnull", "ifzero", "ifset") else o for o in out]
        return out


def spell_facts(cls, parents=()):
    """Base power and damage formula of one spell class, or None if it isn't a spell."""
    fields = {}
    for c in (*reversed(parents), cls):
        fields.update(c.numbers())
    if "baseSpellPower" not in cls.numbers():
        return None
    parts, casts = {}, None
    for c in (cls, *parents):
        parts = parts or damage_methods(c)
        casts = casts or method_formula(c, "getRecastCount")
    for c in (cls, *parents):
        parts = parts or tooltip_damage(c)
    main = next((n for n in ("getDamage", "damage", "aoe_damage") if n in parts),
                max(parts, key=lambda n: parts[n]["power"] * 10 + parts[n].get("mult", 0) + parts[n]["weapon"], default=None))
    out = {"base": fields["baseSpellPower"], "per": fields.get("spellPowerPerLevel", 0), "formula": parts.pop(main, None)}
    if parts:
        out["parts"] = parts
    # Summons use a second cast to send the summon away, so two casts are not two hits.
    if out["formula"] and casts and not casts["power"] and not casts["weapon"] and (casts["level"] or casts["add"] > 2):
        out["formula"]["times"] = [casts["add"], casts["level"]] if casts["level"] else casts["add"]
    return out


def grow(v):
    """A value per level as a number, or as start and step so that value = start + step x level."""
    if isinstance(v, dict):
        step = v.get("per_level", 0)
        return [round(v.get("base", 0) - step, 5), step] if step else v.get("base", 0)
    if isinstance(v, list):
        step = v[1] - v[0] if len(v) > 1 else 0
        if any(abs(b - a - step) > 1e-6 for a, b in zip(v, v[1:])):
            return None
        return [round(v[0] - step, 5), step]
    return v


# How superior_lib works out the damage when it borrows a native spell (its adapters and NativeElementalDamage).
# Its own copies have a base power of 1, so "mult" is Spell power times the school.
BORROWED = {
    "irons_spellbooks:lightning_lance": {"mult": [12, 2]},
    "irons_spellbooks:ice_spikes": {"mult": [11, 1]},
    "irons_spellbooks:sunbeam": {"mult": [10.5, 1.5]},
    "irons_spellbooks:blood_needles": {"mult": [1.75, 0.25], "times": 5},
    "irons_spellbooks:flaming_strike": {"mult": [3, 2], "weapon": 1},
    "irons_spellbooks:ray_of_frost": {"add": 3, "mult": [7.5, 1.5]},
    "irons_spellbooks:raise_hell": {"mult": 15, "weapon": 1},
    "irons_spellbooks:shadow_slash": {"mult": [4, 1], "weapon": 1},
    "irons_spellbooks:blood_slash": {"mult": [9, 1]},
    "irons_spellbooks:echoing_strikes": {"echo": 0.75, "times": [2, 1]},
    "irons_spellbooks:throw": {"mult": [0, 1], "weapon": 1},
    "iss_magicfromtheeast:splitting_shuriken": {"mult": [3, 1]},
    "traveloptics:despair": {"add": 3, "mult": [0, 1.5]},
}
HARMLESS = {"irons_spellbooks:acid_orb", "irons_spellbooks:arcane_shackle", "irons_spellbooks:shield", "traveloptics:blackout",
            "gtbcs_geomancy_plus:pillar_of_the_resounding_earth"}


def stage(d, times=1):
    """One hit of a staged spell: flat, plus a share of spell power and of school power."""
    f = {"add": grow(d.get("flat", 0)), "mult": grow(d.get("spell_power", 0)), "times": times}
    if bonus := d.get("school_power_bonus"):  # counts only the school power above 1
        f["school"] = bonus
        f["add"] = [f["add"][0] - bonus, f["add"][1]] if isinstance(f["add"], list) else f["add"] - bonus
    return {k: v for k, v in f.items() if v not in (0, None) and (k, v) != ("times", 1)}


def over(values, every):
    v = grow(values)
    return [round(n / every, 5) for n in v] if isinstance(v, list) else v / every


def staged(d):
    """Every hit one enemy takes from a spell with its own stages."""
    hits, move = d["impacts"], d["delivery"]
    if "pulse" in hits:
        length = move.get("duration_ticks", {}).get("flat") or move["lifetime_ticks"]
        return [stage(hits["pulse"], over(length, move["pulse_interval_ticks"]))]
    if "blade" in hits:
        return [stage(hits["blade"], move["per_target_limit"]), stage(hits["burst"])]
    return [stage(h) for h in hits.values()]


def blades(family, values):
    """Blades scale with school power alone."""
    v = {k: grow(n) for k, n in values.items()}
    if family == "blade_eruption":
        return [{"school": v["rise"]}, {"school": v["plunge"]}]
    if family == "blade_rain":
        return [{"school": v["damage"], "times": 3}]
    if family == "blade":
        return [{"school": v["damage"], "weapon": v["weapon_coefficient"]}]
    return [{"school": v["damage"]}] if "damage" in v else []


def library_spell(d, family, native):
    """What one superior_lib spell definition does to one enemy."""
    kind, damage, source = d.get("type"), d.get("damage") or {}, d.get("native_spell")
    if "weapon_multiplier" in damage:
        return {"formula": {"weapon": grow(damage["weapon_multiplier"])}}
    if "spell_power" in damage:
        return {"formula": {"mult": grow(damage["spell_power"])}}
    if "impacts" in d:
        first, *more = staged(d)
        return {"formula": first, "more": more} if more else {"formula": first}
    if source in HARMLESS:
        return {"kind": "none"}
    if source in BORROWED:
        return {"formula": BORROWED[source]}
    if source in native and native[source].get("formula"):
        return {k: native[source][k] for k in ("base", "per", "formula") if k in native[source]}
    if kind == "targeted_strike":
        return {"formula": {"mult": grow(damage)}}
    if kind == "orb_strikes":
        return {"formula": {"mult": grow(damage), "times": d["delivery"]["count"]}}
    if kind == "expanding_ground_wave":
        formula = {"mult": grow({"base": damage["fallback_base"], "per_level": damage["fallback_per_level"]})}
        if damage.get("mode") == "spell_and_weapon":
            formula["blade"] = grow({"base": damage["weapon_multiplier_base"], "per_level": damage["weapon_multiplier_per_level"]})
        return {"formula": formula}
    if kind == "phases":
        return {"formula": {"mult": grow(d["power"])}} if d.get("power") else {"kind": "none"}
    if kind == "actions" and "values" in d:
        first, *more = blades(family, d["values"]) or [None]
        return {"formula": first, "more": more} if more else {"formula": first} if first else {"kind": "none"}
    return None


def library_spells(files, native, ids):
    """Finds the definition behind each superior_lib spell: its own file, or the family it belongs to."""
    out = {}
    for name, d in files:
        family, inner = d.get("family", ""), {**d, **d.get("template", {})}
        if "template" in d:
            own = d.get("variants") if isinstance(d.get("variants"), dict) else {}
            named = {"superior_lib:" + n for n in d.get("variant_ids", {}).values()}
            mine = [i for i in ids if i in own or i in named or i.endswith("_" + family)]
        else:
            mine = [i for i in ids if i == "superior_lib:" + name]
        for ident in mine:
            changed = own.get(ident, {}).get("damage") if "template" in d else None
            this = {**inner, "damage": {**inner.get("damage", {}), **changed}} if isinstance(changed, dict) else inner
            if ident not in out and (got := library_spell(this, family, native)):
                out[ident] = {"base": 1, "per": 0, "formula": None, **got}
    return out


# ---------- skills ----------
def slug(text):
    plain = unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", plain.replace("'", "").replace("’", "")).strip("_")


def words(ident):
    return re.split(r"[:/.]", ident)[-1].replace("_", " ").capitalize()


def part_name(ident, title):
    title = re.sub(r"\[translation\.\[[^\]]*\]\]\s*", "", title or "").strip()
    if title:
        return title
    if m := re.match(r"firearm_(body|barrel|grip|stock|magazine|action|receiver|muzzle|pattern)_(.+)", ident):
        return words(m[2]) + " " + m[1]
    return words(ident)


def expand(node, templates, params=None):
    """Fills templates in, so every effect is written out in full."""
    if isinstance(node, list):
        out = []
        for v in node:
            v = expand(v, templates, params)
            out.extend(v) if isinstance(v, list) else out.append(v)
        return out
    if not isinstance(node, dict):
        return node
    if set(node) == {"template_param"}:
        return (params or {}).get(node["template_param"])
    if isinstance(node.get("template"), str) and node["template"] in templates:
        t = templates[node["template"]]
        given = {k: v.get("default") for k, v in t.get("parameters", {}).items() if isinstance(v, dict)}
        given.update(expand(node.get("params", {}), templates, params))
        body = [v for k in ("reactions", "actions", "modifiers") for v in t.get(k, [])]
        return expand(body, templates, given)
    out = {}
    for k, v in node.items():
        if k == "template_fields":
            for name in v:
                out.update((params or {}).get(name) or {})
            continue
        v = expand(v, templates, params) if k not in ("chance", "amount", "increase_damage", "more_damage") or isinstance(v, dict) else v
        if v is not None:
            out[k] = v
    return out


def _effect_name(e, names):
    ident = e if isinstance(e, str) else e.get("id") or e.get("group") or ""
    if isinstance(ident, list):
        ident = ident[0] if ident else ""
    return names.get("effect." + ident.replace(":", ".", 1)) or words(ident)


STATES = {"harmful_effect": "has a harmful effect", "knocked_down": "is knocked down"}


# A trigger with one of these only follows its own ability, so it does not happen on every hit.
OWN_ABILITY = ("from", "origin", "consumed_prime", "projectile_flag", "session", "spell_match", "flag", "swing_prime",
               "strike", "shared_region", "control_region", "owned_mark", "other_projectile_hit")
HIT_EVENTS = {"attack", "cast", "hit", "melee_hit", "crit", "projectile_hit", "spell_hit"}


PHRASES = {
    "Target has Curses": "Target is cursed", "Target has Frozen or shocked": "Target is frozen or shocked",
    "Target is owned classification": "Right kind of target", "You are type": "Right kind of target", "You are type tag": "Right kind of target",
    "Target is type tag": "Right kind of target", "Not: target is boss": "Target is not a boss", "Not: you are on the ground": "You are in the air",
    "You are grounded": "You are on the ground", "Not: you are mounted": "You are not mounted", "Not: you are swimming": "You are not swimming",
    "Not: target is marked by you": "Target is not marked by you", "Not: from the ability": "Not from the ability itself",
    "Target health fraction in range": "Target is in the right health range", "Health fraction in range": "Right health range",
    "Pre hit health fraction in range": "Right health range", "Current health in range": "Right health range",
    "Target distance in range": "Target is at the right distance", "Bloodlust in range": "Enough Bloodlust", "Venom charge in range": "Enough Venom Charge",
    "Target effect group count in range": "Target has enough effects", "Firearm rounds before in range": "Right number of rounds loaded",
    "Unholy oath fire spit in range": "Unholy Oath fire spit is ready", "Bow draw progress in range": "Bow drawn far enough",
    "Whip targets before in range": "Enough whip targets", "Bow target hits before in range": "Enough bow hits on the target",
    "Attachment hits before in range": "Enough attachment hits", "Action released charges in range": "Enough charges released",
    "Beam contact ticks in range": "Beam held long enough", "Beam target index in range": "Later targets of the beam",
    "Mining fever in range": "Enough Mining Fever", "Not: special shot": "Not a special shot", "Pre invisible": "You are invisible",
    "Horse": "You are mounted", "You are horse mount": "You are mounted", "Companion attack": "Attack by a companion",
    "Target current health in range": "", "Attachment hits in range": "Enough attachment hits", "Once count in range": "Every few hits",
    "Look pitch in range": "Looking the right way", "Target health before fraction in range": "Target is in the right health range",
    "Entity attack": "Direct attack", "Enemy source": "Hit by an enemy", "Not: owned cast": "Not your own cast",
}
# Hold for any ordinary attack or cast.
ALWAYS = {"Target is alive", "Target is attackable", "You are alive", "Original member", "Not: link propagation suppressed", "Not: member returning",
          "Not from the ability itself", "Not your own cast", "Not a special shot", "Owned cast", "Effect gained", "Not: target is kind"}


def tidy(texts):
    """Joins conditions into plain words, without repeats or conditions that always hold."""
    out = []
    for text in texts:
        options = []
        for option in text.split(" or "):
            option = PHRASES.get(option, option)
            if option and option not in ALWAYS and option not in options:
                options.append(option)
        text = PHRASES.get(text) or " or ".join(options)
        if text and text not in out:
            out.append(text)
    return ", ".join(out)


def slot_name(text):
    return re.sub(r"^Empty (.+) Slot$", r"\1", text).replace("-", " ")


def _condition(m, names):
    """The situation a bonus needs, in words. Empty when it always applies."""
    out = []
    if isinstance(e := m.get("effect"), (str, dict)) and "on" not in m:
        out.append(("Target has " if isinstance(e, dict) and e.get("target") == "target" else "You have ") + _effect_name(e, names))
    if isinstance(e := m.get("entity"), dict) and "state" in e:
        who = "Target " if e.get("target") == "target" else "You are "
        state = e["state"]
        out.append(who + (STATES.get(state, "is " + state.replace("_", " ")) if who == "Target " else state.replace("_", " ")))
    if isinstance(c := m.get("ability_choice"), dict):
        out.append("Choice: " + words(str(c.get("id", ""))))
    fact = m.get("fact")
    if fact == "headshot":
        out.append("Headshot")
    elif isinstance(fact, str):
        out.append(words(fact))
    for c in m["compare"] if isinstance(m.get("compare"), list) else [m["compare"]] if "compare" in m else []:
        left = c.get("left", {}) if isinstance(c, dict) else {}
        out.append(words(str(left.get("fact") or left.get("resource") or "special condition")) + " in range")
    for key, text in (("consumed_prime", "Primed hit"), ("projectile_flag", "Special shot"), ("flag", "While active"),
                      ("swing_prime", "Primed swing"), ("session", "During the ability"), ("origin", "From the ability"),
                      ("owned_mark", "Target is marked by you"), ("shared_region", "Inside your area"), ("restrained_by_spell", "Target is restrained"),
                      ("other_projectile_hit", "Another projectile already hit"), ("control_region", "Inside your area"), ("in_region", "Inside your area")):
        if key in m:
            out.append(text)
    if m.get("side") == "taken":
        out.append("Hit by an enemy")
    if "owned" in (m.get("event_entity"), m.get("by")):
        out.append("Attack by a companion")
    if "swing_cycle" in m:
        out.append({"first": "First swing", "last": "Final swing"}.get(m["swing_cycle"], "Second swing"))
    active = m.get("active")
    if isinstance(active, dict) and active.get("of") == "prime":
        out.append("Primed hit")
    elif isinstance(active, dict) and active.get("of") == "window" and isinstance(active.get("id"), str):
        title = words(re.sub(r"_active$", "", active["id"].split(":")[-1].split("/")[0])).title()
        out.append("During " + re.sub(r" (Of|The|And)\b", lambda m: m[0].lower(), title))
    tags = json.dumps(m.get("tag", ""))
    out += [text for tag, text in (("immolate_detonation", "Immolation exploding"), ("flowing_perfect_cut", "Perfect cut"), ("flowing_good_cut", "Good cut")) if tag in tags]
    for n in m["not"] if isinstance(m.get("not"), list) else [m["not"]] if isinstance(m.get("not"), dict) else []:
        if (text := _condition(n, names)) and isinstance(n, dict):
            out.append(PHRASES.get(t := "Not: " + text[0].lower() + text[1:], t))
    if isinstance(m.get("any"), list):
        texts = [t for a in m["any"] if isinstance(a, dict) and (t := _condition(a, names))]
        if texts:
            out.append(" or ".join(texts))
    return tidy(out)


def _domain(m):
    tags = json.dumps(m.get("tag", ""))
    if "strike" in m:
        return "strike"
    if m.get("type") == "bullet":
        return "bullet"
    if m.get("type") == "thrown" or "shuriken" in json.dumps(m.get("any", "")):
        return "thrown"
    if m.get("physical_projectile") or m.get("has_projectile") or "method:projectile" in tags:
        return "ranged"
    if "method:spell" in tags or "spell_match" in m:
        return "spell"
    if m.get("melee_hit") or "method:melee" in tags or m.get("swing_prime"):
        return "melee"
    return "any"


def _amounts(expr, values, unlocks, names):
    """Yields (values, stack name, extra condition) for a bonus."""
    if isinstance(expr, str) and expr.startswith("$") and expr[1:] in values:
        expr = values[expr[1:]]
    if plain := rank_values(expr, values, unlocks):
        yield plain, None, None
        return
    if not isinstance(expr, dict):
        return
    for part in expr.get("instead", []) if isinstance(expr.get("instead"), list) else []:
        if v := rank_values(part.get("amount"), values, unlocks):
            yield v, None, part.get("when", {})
    stack = None
    if isinstance(expr.get("resource"), str):
        stack, base = words(expr["resource"]), expr.get("base", expr.get("scale", 1))
    elif "stacks" in str(expr.get("fact", "")) and "effect" in expr:
        stack, base = _effect_name(expr["effect"], names), expr.get("scale", 1)
    elif "fact" not in expr and "base" in expr and "instead" not in expr and not expr.get("capture"):
        base = expr["base"]
    else:
        return
    v = rank_values(base, values, unlocks)
    if v is None:
        return
    divide = rank_values(expr.get("divide_by", 1), values, unlocks)
    if divide and all(divide):
        yield [round(a / b, 6) for a, b in zip(v, divide)], stack, None


def _walk(node, on=None, inherited=None):
    """Every action together with the event and conditions of the reaction it belongs to."""
    if isinstance(node, list):
        for v in node:
            yield from _walk(v, on, inherited)
    elif isinstance(node, dict):
        on = node.get("on", on) if isinstance(node.get("on"), str) else on
        ctx = {**(inherited or {}), **{k: v for k, v in node.items() if k not in ("actions", "on_success", "component")}}
        yield on, node, ctx
        for k in ("actions", "on_success"):
            if k in node:
                yield from _walk(node[k], on, {k2: v for k2, v in ctx.items() if k2 not in ("cast", "level")})


GROUPS = {}  # effect groups of the pack, filled in when it is read
ONE_LEVEL = ("apply", "refresh", "extend_or_apply")  # these set the effect again and never add to it
REMOVES = ("consume_all", "extend", "multiply_existing", "cleanse")


def _cast_spells(node):
    """The spells an action can cast, each with the condition that picks it."""
    cast = node.get("cast")
    if isinstance(cast, str) and ":" in cast:
        yield cast, None
    elif isinstance(cast, dict) and isinstance(cast.get("family"), str):
        school = str(cast.get("school", ""))
        yield f"superior_lib:{school.split(':')[1] if ':' in school else '{school}'}_{cast['family']}", None
    elif isinstance(cast, dict) and isinstance(cast.get("spells"), dict):
        for key, spell in cast["spells"].items():
            yield spell, {"ability_choice": {"id": key}}


def _given_effects(node):
    """Effects an action applies, each with its share of the chance."""
    given = node.get("add_effect") or node.get("contribute_effect") or node.get("maintain_effect")
    if not given or node.get("mode") in REMOVES:
        return
    if isinstance(given, str):
        yield given, 1
    elif isinstance(given, dict) and (members := GROUPS.get(given.get("group"))):
        one = node.get("random_count") or node.get("selection")
        for m in members:
            yield m, 1 / len(members) if one else 1


def _seconds(node, values, unlocks):
    """How long an effect lasts. Effects that hold as long as a condition does get a second at a time."""
    if "maintain_effect" in node:
        return [1] * RANKS
    ticks = rank_values(node.get("duration_ticks"), values, unlocks)
    return ticks and [round(t / 20, 3) if t >= 0 else 3600 for t in ticks]


def _direct_damage(node):
    """Extra damage taken from the hit itself (`echo`) or from the weapon (`strike`)."""
    amount = node.get("amount") if node.get("damage") == "direct" else node.get("damage")
    if not isinstance(amount, dict):
        return None
    kind = {"accepted_damage": "echo", "native_action_damage": "echo", "previous_weapon_damage": "strike", "held_weapon_damage": "strike",
            "attack_damage": "strike"}.get(amount.get("fact"))
    return kind and "multiply" not in amount and (kind, amount.get("base", amount.get("scale", 1))) or None


def _follows(e, ctx):
    """Whether only the ability itself sets this off."""
    return any(k in ctx and not (k == "spell_match" and "by" in e) for k in OWN_ABILITY)


def _event(on, ctx):
    """The event as narrow as the files make it."""
    if ctx.get("critical_hit"):
        return "crit"
    if on == "hit":
        method = ctx.get("damage_method") or ("spell" if ctx.get("type") == "spell" else "")
        if ctx.get("has_projectile") or ctx.get("physical_projectile"):
            method = "ranged"
        on = {"melee": "melee_hit", "ranged": "projectile_hit", "spell": "spell_hit"}.get(method, on)
    if isinstance(once := ctx.get("once"), dict) and once.get("per") in ("cast", "action", "cast_family"):
        on = {"spell_hit": "cast", "hit": "attack"}.get(on, on)
    return on or "use"


def _by(ctx):
    """The spells whose hits or casts count, by id or school. Empty for any."""
    if any(k in ctx for k in ("from", "origin")):
        return []
    match = ctx.get("spell_match") if isinstance(ctx.get("spell_match"), dict) else {}
    many = lambda v: v if isinstance(v, list) else [v] if v else []
    ids = [v for v in many(ctx.get("spell")) + many(match.get("id")) if isinstance(v, str) and ":" in v]
    return ids + ["school:" + v.split(":")[-1] for v in many(match.get("school")) if isinstance(v, str)]


def _trigger(on, ctx, ability, values, unlocks, names):
    """What sets an action off: event, chance per rank and seconds between uses."""
    chance = [1] * RANKS
    for key in ("chance", "action_chance"):
        if key in ctx:
            got = next((v for v, stack, _ in _amounts(ctx[key], values, unlocks, names) if not stack), None)
            if not got:
                return None
            chance = [round(a * b, 6) for a, b in zip(chance, got)]
    lowest = ctx.get("min_rank")
    if isinstance(lowest, int):
        chance = [v if n + 1 >= lowest else 0 for n, v in enumerate(chance)]
    out = {"v": chance, "on": _event(on, ctx)}
    if by := _by(ctx):
        out["by"] = by
    if "module" in json.dumps(ctx.get("item_match", "")):
        out["weapon"] = True
    cooldown = rank_values(ctx.get("cooldown_ticks"), values, unlocks)
    if cooldown:
        out["cooldown"] = _in_seconds(cooldown)
    elif out["on"] == "use" and (own := uses(ability)):
        out["cooldown"] = own["cooldown"]
    return out


def _in_seconds(ticks):
    seconds = [t / 20 for t in ticks]
    return seconds[0] if len(set(seconds)) == 1 else seconds


def uses(ability):
    """How often an activated ability can be used."""
    ticks = rank_values(ability.get("cooldown_ticks"), ability.get("values", {}))
    return {"kind": "use", "cooldown": _in_seconds(ticks)} if ticks and all(ticks) else None


def skill_effects(ability, templates, names):
    values = ability.get("values", {})
    unlocks, titles = {}, {}
    perks = [p for p in ability.get("perks", []) if isinstance(p, dict)]
    for i, p in enumerate(perks):
        ident = p.get("id") or slug(p.get("title", ""))
        unlocks[ident] = p.get("unlock_rank", (3, 5)[min(i, 1)])
        titles[ident] = names.get("__plain__", lambda t: t)(p.get("title", "")) if callable(names.get("__plain__")) else p.get("title", "")
    out = []

    def add(effect, ctx, extra=None):
        perk = ctx.get("perk") or ctx.get("has_perk")
        if isinstance(perk, str):
            effect["perk"] = titles.get(perk, words(perk))
        when = tidy(p for t in (_condition({k: v for k, v in ctx.items() if k != "on"}, names) if effect["kind"] != "attr" else "",
                                     _condition(extra, names) if extra else "") for p in t.split(", "))
        if when:
            effect["when"] = when
        if effect not in out:
            out.append(effect)

    for m in expand(ability.get("modifiers", []), templates):
        if not isinstance(m, dict):
            continue
        for key, kind in (("increase_damage", "increased"), ("more_damage", "more"), ("multiply_damage", "more"), ("critical_chance_increased", "crit chance")):
            if key not in m:
                continue
            for v, stack, extra in _amounts(m[key], values, unlocks, names):
                if key == "multiply_damage":
                    v = [round(a - 1, 6) for a in v]
                e = {"kind": kind, "v": v, "for": _domain(m)}
                match = m.get("spell_match")
                if isinstance(match, dict) and isinstance(match.get("id"), str):
                    e["spell"] = match["id"]
                if stack:
                    e["stack"] = stack
                add(e, m, extra)

    events = expand([ability.get("reactions", []), ability.get("on_start", []), ability.get("use", [])], templates)
    for on, node, ctx in _walk(events):
        if node.get("modify_attribute") and isinstance(node.get("attribute_id"), str):
            op = {"addition": "+", "multiply_base": "%", "multiply_total": "x"}.get(node.get("operation", "addition"))
            for v, stack, extra in _amounts(node.get("amount"), values, unlocks, names):
                e = {"kind": "attr", "v": v, "attr": node["attribute_id"], "op": op}
                if stack:
                    e["stack"] = stack
                add(e, ctx, extra)
        for name, choice in _cast_spells(node):
            trigger = _trigger(on, ctx, ability, values, unlocks, names)
            level = rank_values(node.get("level", 1), values, unlocks)
            if trigger is None or level is None:
                continue
            e = {"kind": "cast", "v": trigger.pop("v"), "spell": name, "level": level, **trigger}
            if _follows(e, ctx) or (e["on"] not in HIT_EVENTS and "cooldown" not in e):
                e["linked"] = True
            add(e, ctx, choice)
        for effect, share in _given_effects(node):
            trigger = _trigger(on, ctx, ability, values, unlocks, names)
            seconds = _seconds(node, values, unlocks)
            stacks = rank_values(node.get("level", node.get("stacks", 1)), values, unlocks) or [1] * RANKS
            if trigger is None or seconds is None:
                continue
            mode = "level" if "level" in node or node.get("mode") in ONE_LEVEL else "own" if node.get("mode") == "independent_stack" else \
                "time" if node.get("mode") == "add_duration" or node.get("duration_policy") == "add" or node.get("add_duration") else "stack"
            top = rank_values(node.get("max_stacks"), values, unlocks)
            e = {"kind": "buff", "effect": effect, "name": _effect_name(effect, names), "v": [round(c * share, 6) for c in trigger.pop("v")],
                 "stacks": stacks, "max": stacks if mode == "level" else top or [256] * RANKS, "seconds": seconds, "mode": mode, **trigger}
            if node.get("target") == "self" or "add_effect" not in node and node.get("target") is None and node.get("during") not in ("restraint", "combat_chain"):
                e["self"] = True
            if _follows(e, ctx):
                e["linked"] = True
            add(e, {k: v for k, v in ctx.items() if k not in ("add_effect", "contribute_effect", "maintain_effect")})
        if (hit := _direct_damage(node)) and (share := rank_values(hit[1], values, unlocks)):
            trigger = _trigger(on, ctx, ability, values, unlocks, names)
            if trigger:
                e = {"kind": hit[0], "share": share, **trigger}
                if _follows(e, ctx):
                    e["linked"] = True
                add(e, ctx)
        if node.get("delivery") == "event_replay" and node.get("cast") == "event" and (trigger := _trigger(on, ctx, ability, values, unlocks, names)):
            add({"kind": "echo", "for": "spell", **trigger}, ctx)
    return out


# ---------- items worn in curio slots ----------
def bare(script):
    """A script without its comments."""
    return re.sub(r"/\*.*?\*/|(?<!:)//[^\n]*", "", script, flags=re.S)


def item_tags(pack):
    """Every item tag by id. A later file adds to an earlier one unless it replaces it."""
    out = {}
    for n, d in pack.read(r"data/[^/]+/tags/items/.*\.json$"):
        if isinstance(d, dict):
            ident = n.split("/")[1] + ":" + n.split("/tags/items/")[1][:-5]
            if d.get("replace"):
                out[ident] = []
            out.setdefault(ident, []).extend(v if isinstance(v, str) else v["id"] for v in d.get("values", []))
    return out


def script_tags(script):
    """Tags that the pack's own script adds, written as `'tag': ['item', ...]`."""
    found = re.findall(r"'([\w.-]+:[\w./-]+)'\s*:\s*\[([^\]]*)\]", bare(script))
    return {tag: re.findall(r"'([^']+)'", items) for tag, items in found}


def members(tags, tag, seen=()):
    """The items of a tag and of all tags inside it."""
    for v in tags.get(tag, []):
        if not v.startswith("#"):
            yield v
        elif v[1:] not in seen:
            yield from members(tags, v[1:], (*seen, tag))


def worn_in(tags, more, merged):
    """The curio slots of every item."""
    tags = {t: tags.get(t, []) + more.get(t, []) for t in {*tags, *more}}
    out = {}
    for tag in sorted(t for t in tags if t.startswith("curios:")):
        slot = tag.split(":")[1]
        for i in members(tags, tag):
            slots = out.setdefault(i, [])
            if merged.get(slot, slot) not in slots:
                slots.append(merged.get(slot, slot))
    return out


def allowed(d, mods):
    """Whether the conditions of a data file hold with these mods."""
    def holds(c):
        kind = c.get("type", "").split(":")[-1]
        if kind == "mod_loaded":
            return c["modid"] in mods
        if kind == "not":
            return not holds(c["value"])
        if kind in ("and", "or"):
            return (all if kind == "and" else any)(holds(v) for v in c["values"])
        return kind != "false"
    return all(holds(c) for c in d.get("conditions") or [] if isinstance(c, dict))


def mod_names(toml):
    """Ids and names of the mods that a jar's description lists."""
    out = {}
    for part in toml.split("[[")[1:]:
        f = dict(re.findall(r"""(?m)^\s*(modId|displayName)\s*=\s*["']([^"'\n]+)""", part)) if part.startswith("mods]]") else {}
        if "modId" in f:
            out[f["modId"]] = f.get("displayName", f["modId"]).strip()
    return out


def titled(ident):
    return re.sub(r"[:/._]+", " ", re.split(r"[:/]", ident)[-1]).title()


def _made(d):
    """Ids of the items a recipe makes."""
    for key in ("result", "results", "output", "outputs"):
        for r in d[key] if isinstance(d.get(key), list) else [d.get(key)]:
            r = r.get("item", r.get("id")) if isinstance(r, dict) else r
            if isinstance(r, str):
                yield r


def _loot(d):
    """Ids in a loot table: items, and other tables with a `#` in front."""
    if isinstance(d, dict):
        kind = str(d.get("type", "")).split(":")[-1]
        if kind in ("item", "loot_table") and isinstance(d.get("name"), str):
            yield ("#" if kind == "loot_table" else "") + d["name"]
        for v in d.values():
            yield from _loot(v)
    elif isinstance(d, list):
        for v in d:
            yield from _loot(v)


def item_sources(pack, mods):
    """Where each item comes from: recipes, chests and creatures. Any other loot counts only when there is nothing else."""
    out, other = collections.defaultdict(set), collections.defaultdict(set)
    for _, d in pack.read(r"data/[^/]+/recipes/.*\.json$"):
        if isinstance(d, dict) and allowed(d, mods):
            kind = str(d.get("type", ""))
            how = "Pedestal ritual" if "pedestal_ritual" in kind else "Smithing table upgrade" if "smithing" in kind else "Crafting"
            for i in _made(d):
                out[i].add(how)
    tables = {n.split("/")[1] + ":" + n.split("/loot_tables/")[1][:-5]: list(_loot(d))
              for n, d in pack.read(r"data/[^/]+/loot_tables/.*\.json$") if "/loot_tables/blocks/" not in n}
    inner = {i for v in tables.values() for i in v if i.startswith("#")}
    for name in tables:
        where, label = (out, "Found in chests: ") if "chests/" in name else (out, "Dropped by ") if ":entities/" in name else (other, "Loot: ")
        if where is out or "#" + name not in inner:
            for i in members(tables, name):
                where[i].add(label + titled(name))
    return {i: sorted(v) for i, v in {**other, **out}.items()}


def boss_drops(script):
    """Rewards that the pack gives its bosses."""
    out, boss, inside, item = {}, None, False, None
    for line in bare(script).splitlines():
        if m := re.match(r'\s*"([\w.-]+:[\w./-]+)"\s*:\s*\{', line):
            boss, inside = m[1], False
        elif re.match(r'\s*"drops"\s*:\s*\[', line):
            inside = True
        elif re.match(r"\s*\]", line):
            inside = False
        if inside:
            item = m[1] if (m := re.search(r'"item"\s*:\s*"([^"]+)"', line)) else item
            if item and boss and (m := re.search(r'"chance"\s*:\s*([\d.]+)', line)):
                if float(m[1]) > 0:
                    out.setdefault(item, []).append("Dropped by " + titled(boss))
                item = None
    return out


def script_recipes(script):
    out = {}
    for how, pattern in (("Crafting", r"\.create\.filling\(\s*[\"']([^\"']+)"), ("Summoning altar", r"\.itemOutput\(\s*[\"']([^\"']+)")):
        for i in re.findall(pattern, bare(script)):
            out.setdefault(i, []).append(how)
    return out


def script_tooltip(script, ident):
    m = re.search(r"addAdvanced\(\s*[`'\"]" + re.escape(ident) + r"[`'\"](.*?)(?:\.addAdvanced\(|\Z)", script, re.S)
    lines = ["".join(re.findall(r"`([^`]*)`", line)).strip() for line in bare(m[1]).splitlines() if "text.add(" in line] if m else []
    return "\n".join(line for line in lines if line)


# Lines that the Artifacts mod shows only with other settings than this pack's, and lines about keys.
OTHER_SETTINGS = {"multiple_levels", "infinite", "full", "chance", "not_consumed", "keymapping"}


def item_text(ident, names, script):
    """An item's description in the game's own words."""
    space, name = ident.split(":")
    if space == "kubejs":
        return script_tooltip(script, ident)
    if space == "artifacts":
        shared = "drinking_hat" if name.endswith("drinking_hat") else name
        keys = [k for k in names if re.match(rf"artifacts\.tooltip\.item\.{shared}(\.|$)", k) and k.split(".")[-1] not in OTHER_SETTINGS]
        if name == "plastic_drinking_hat":  # only the other hat has the joke
            keys = [k for k in keys if not k.endswith(".special")]
        return "\n".join(names[k].replace("%s", names.get("artifacts.tooltip.tool_tier.2", "%s")) for k in keys)
    keys = [k for k in names if re.match(rf"(item|block)\.{space}\.{name}\.desc(_\d+)?$", k)]
    if hint := re.search(r"quiver$|rune_pouch$", name):
        keys = keys or [k for k in [f"item.{space}.{hint[0]}.hint"] if k in names]
    return "\n".join(names[k] for k in sorted(keys))


def item_icon(pack, ident):
    """The item's 16 by 16 picture as base64."""
    space, name = ident.split(":")
    model = pack.file(f"assets/{space}/models/item/{name}.json")
    layer = (json.loads(model, strict=False).get("textures") or {}).get("layer0") if model else None
    if space == "kubejs":
        made = re.search(rf"create\('{name}'[^\n]*?texture\([`'](?:kubejs:)?([^`']+)", pack.text("kubejs", "startup_scripts", "item_registry.js"))
        folder = "legendary_items" if name in ("nebulous_flux", "frozen_memory") else "boss_items"
        layer = "kubejs:" + (made[1] if made else f"item/{folder}/{name}")
    layer = layer or f"{space}:item/{name}"
    where, path = layer.split(":") if ":" in layer else ("minecraft", layer)
    png = pack.file(f"assets/{where}/textures/{path}.png")
    return base64.b64encode(png).decode() if png else None


def curios(pack, data):
    """Items that fit in a curio slot and can be obtained, but are not in the guide's list, and slots that list lacks."""
    read = lambda *path: pack.text("kubejs", *path)
    merged = {r["from"]: r["to"] for r in json.loads(pack.text("config", "superior_additions", "curio_slot_remaps.json"))["remaps"]}
    given, known = slots(pack)["slots"], {i[0]: i for i in data["it"]}
    names, tags = pack.names, item_tags(pack)
    worn = worn_in(tags, script_tags(read("server_scripts", "Misc", "tags.js")), merged)
    hidden = set(re.findall(r"'([\w.-]+:[\w./-]+)'", bare(read("server_scripts", "recipe_viewer.js"))))
    hidden |= {i for t in tags if t.split(":")[1].startswith("retired_") for i in members(tags, t)}
    found = item_sources(pack, pack.mods)
    for more in (script_recipes(read("server_scripts", "Recipes", "questline_recipes.js")), boss_drops(read("startup_scripts", "superior_boss_definitions.js"))):
        for i, how in more.items():
            found[i] = sorted({*found.get(i, []), *how})
    registry, tooltips = bare(read("startup_scripts", "item_registry.js")), read("client_scripts", "tooltips.js")
    items, extra = [], {}
    for ident, fits in sorted(worn.items()):
        space, name = ident.split(":")
        if ident in known:
            have = {merged.get(s, s) for s in known[ident][13]}
            if new := [s for s in fits if s not in have and given.get(s)]:
                extra[ident] = new
            continue
        # Elixirs have a list of their own.
        if fits == ["consumable"] or ident in hidden or not found.get(ident):
            continue
        title = names.get(f"item.{space}.{name}") or names.get(f"block.{space}.{name}")
        if space == "kubejs":
            m = re.search(rf"create\('{name}'.*?displayName\('([^']+)'", registry)
            title = m[1] if m else titled(name)
        elif title and "%" in title:
            title = titled(name) + names.get(f"gui.{space}.suffix", "")
        # The script still makes a second Effigy, which a mod has since replaced.
        if title and not (space == "kubejs" and any(i[1].lower() == title.lower() for i in data["it"])):
            items.append({"id": ident, "name": title, "mod": "Superior" if space == "kubejs" else pack.mods.get(space, space), "kind": titled(fits[0]), "slots": fits,
                          "text": item_text(ident, names, tooltips), "sources": found[ident], "icon": item_icon(pack, ident)})
    return {"items": items, "slots": extra}


# ---------- reading the pack ----------
ATTRS = {
    "attributeslib:crit_chance": "Critical chance", "attributeslib:crit_damage": "Critical damage",
    "miapi:generic.crit_chance": "Critical chance", "miapi:generic.crit_damage": "Critical damage",
    "irons_spellbooks:cast_time_reduction": "Cast speed", "miapi:generic.projectile_damage": "Projectile damage",
    "irons_artifice:damage": "Firearm damage", "irons_artifice:fire_rate": "Fire rate",
    "gtbcs_spell_lib:spell_crit_chance": "Spell crit chance", "superior_lib:generic.thrown_projectile_damage_mult": "Thrown damage",
}


def label(attr):
    if attr in ATTRS:
        return ATTRS[attr]
    return re.sub(r" (mult|flat)$", "", words(attr))


def core_stats(profile):
    """Rows of [core stat, stat it raises, points needed per step, amount per step, operation]."""
    op = {"addition": "+", "multiply_base": "%", "multiply_total": "x"}
    return [[label(a["attribute"]), label(e["target"]), e["every"], e["amount"], op[e["operation"]]]
            for a in profile["attributes"] for e in a["effects"]]


class Pack:
    def __init__(self, root):
        self.root = root
        self.jars = [zipfile.ZipFile(j) for j in sorted(glob.glob(os.path.join(glob.escape(root), "mods", "*.jar")))]
        # Mod names by id, with the mods packed inside other mods.
        self.mods = {}
        for z in self.jars:
            inner = [zipfile.ZipFile(io.BytesIO(z.read(n))) for n in z.namelist() if re.match(r"META-INF/(jarjar|jars)/.*\.jar$", n)]
            for own in (*inner, z):
                if "META-INF/mods.toml" in own.NameToInfo:
                    self.mods.update(mod_names(own.read("META-INF/mods.toml").decode("utf8", "ignore")))
        self.names = {}
        for _, d in self.read(r"assets/[^/]+/lang/en_us\.json$"):
            if isinstance(d, dict):
                self.names.update({k: re.sub("§.", "", v) for k, v in d.items() if isinstance(v, str)})

    def read(self, pattern):
        """(path, content) from every jar, then KubeJS, so the pack's own changes come last."""
        want = re.compile(pattern)
        for z in self.jars:
            for n in z.namelist():
                if want.match(n):
                    try:
                        yield n, json.loads(z.read(n).decode("utf8"), strict=False)
                    except ValueError:
                        pass
        base = os.path.join(self.root, "kubejs")
        for folder in ("data", "assets"):
            for here, _, files in os.walk(os.path.join(base, folder)):
                for f in files:
                    path = os.path.join(here, f)
                    n = os.path.relpath(path, base).replace("\\", "/")
                    if want.match(n):
                        try:
                            with open(path, encoding="utf8") as h:
                                yield n, json.loads(h.read(), strict=False)
                        except ValueError:
                            pass

    def file(self, name):
        """One file as bytes: the pack's own if it has one, then the mods'."""
        path = os.path.join(self.root, "kubejs", name)
        if os.path.isfile(path):
            with open(path, "rb") as h:
                return h.read()
        return next((z.read(name) for z in self.jars if name in z.NameToInfo), None)

    def text(self, *path):
        with open(os.path.join(self.root, *path), encoding="utf8") as h:
            return h.read()


def guide():
    with open(os.path.join(HERE, "content", "pages", "all-builds.html"), encoding="utf8") as h:
        page = h.read()
    return json.loads(page.split('<script id="data" type="application/json">', 1)[1].split("</script>", 1)[0])


def slots(pack):
    files, given = [], set()
    for n, d in pack.read(r"data/[^/]+/curios/(slots|entities)/.*\.json$"):
        if "/slots/" in n:
            files.append((n.split("/slots/")[1][:-5], d))
        elif any("player" in e for e in d.get("entities", [])):
            given.update(d.get("slots", []))
    cfg = json.loads(pack.text("config", "superior_additions", "curio_slot_remaps.json"))
    counts = slot_counts(files, cfg["remaps"], given)
    for r in cfg["remove"]:
        counts.pop(r["slot"], None)
    return {"slots": counts, "merged": {r["from"]: r["to"] for r in cfg["remaps"]}}


def two_handed_parts(pack, modules):
    """Parts that turn a melee weapon into one that needs both hands."""
    types = set()
    for _, d in pack.read(r"data/superior_miapi/superior_miapi/modular_weapon_types/.*\.json$"):
        types |= {t["id"] for t in d if t.get("two_handed") and "bow" not in t["id"]}

    def kinds(o):
        for k, v in o.items() if isinstance(o, dict) else enumerate(o) if isinstance(o, list) else ():
            if k == "weapon_type" and isinstance(v, str):
                yield v
            else:
                yield from kinds(v)
    return {name for name, m in modules.items() if types & set(kinds(m))}


def parts(pack):
    modules, extensions = {}, []
    for n, d in pack.read(r"data/[^/]+/(modules|module_extensions)/.*\.json$"):
        if "/module_extensions/" in n:
            extensions.append(d)
        elif isinstance(d, dict) and "name" in d:
            modules[d["name"]] = d
    for d in extensions:
        if d.get("name") in modules:
            overlay(modules[d["name"]], d)
    keep, todo = {}, [m for m in modules if WEAPON_ROOTS.match(m) and "runtime" not in m]
    roots = list(todo)
    while todo:
        name = todo.pop()
        if name in keep:
            continue
        m = modules[name]
        title = part_name(name, pack.names.get("miapi.module." + name))
        entry = {"name": title, "in": m.get("allowedInSlots") or [], "materials": (m.get("allowedMaterial") or {}).get("allowedMaterials", [])}
        attrs = []
        for a in m.get("attributes") or []:
            if isinstance(a, dict) and a.get("slot") == "mainhand" and "mining_speed" not in a["attribute"]:
                op = {"+": "+", "*": "%", "**": "x"}[a.get("target_operation") or a["operation"]]
                if str(a["value"]).strip() not in ("0", "0.0"):
                    attrs.append([label(a["attribute"]), op, str(a["value"])])
        if attrs:
            entry["attrs"] = attrs
        if size := (m.get("module_stats") or {}).get("blade_size"):
            entry["size"] = float(size)
        for key in ("superiorFirearm", "superiorFirearmAction", "superiorFirearmBarrel", "superiorFirearmPattern", "superiorFirearmReceiver",
                    "superiorFirearmMagazine", "repeaterCrossbow"):
            if isinstance(m.get(key), dict):
                entry.setdefault("fire", {})[key.replace("superiorFirearm", "").lower() or "all"] = {
                    k: v for k, v in m[key].items() if isinstance(v, (int, float, str)) and k != "presentation"}
        sub = []
        for key, s in sorted((m.get("slots") or {}).items()):
            allowed = [a for a in s.get("allowed", [])]
            fits = [o for o, v in modules.items() if set(allowed) & set(v.get("allowedInSlots") or []) and "runtime" not in o]
            if fits and not any("gem" in a or "socket" in a for a in allowed):
                sub.append({"key": key, "name": slot_name(pack.names.get(s.get("translationKey", ""), words(allowed[0]))), "fits": sorted(fits)})
                todo.extend(fits)
        if sub:
            entry["slots"] = sub
        keep[name] = entry
    for name in two_handed_parts(pack, modules) & set(keep):
        keep[name]["two_handed"] = True
    materials = {}
    for _, d in pack.read(r"data/[^/]+/materials/.*\.json$"):
        if isinstance(d, dict) and "key" in d:
            procs = [p for v in (d.get("properties") or {}).values() if isinstance(v, dict) for p in v.get("spell_procs", []) if isinstance(p, dict)]
            materials[re.sub(r"\W", "_", d["key"])] = {"groups": d.get("groups", []), **({"procs": procs} if procs else {})}
    used = sorted({m for m, v in keep.items()})
    return {"roots": sorted(r for r in roots if r in keep), "modules": {k: keep[k] for k in used}, "materials": materials}


def strike(d):
    """An attack of the spell engine: its share of the weapon's damage and how often it lands on one target."""
    attacks = (d.get("deliver", {}).get("melee") or {}).get("attacks")
    if attacks:
        shares = [1 + a.get("damage_bonus", 0) for a in attacks]
    else:
        shares = [i["action"].get("damage", {}).get("spell_power_coefficient", 1.0) for i in d.get("impacts", []) if i.get("action", {}).get("type") == "DAMAGE"]
    if not sum(shares):
        return None
    return {"kind": "strike", "formula": {"weapon": round(sum(shares) / len(shares), 4), "times": len(shares)}}


def strikes(pack):
    """Every strike that uses the weapon's damage, by id. A later file replaces an earlier one."""
    out = {}
    for n, d in pack.read(r"data/(rpg_series|superior_lib|superior_miapi)/spell/.*\.json$"):
        if isinstance(d, dict) and str(d.get("school", "")).startswith("spell_power:physical_melee"):
            out[n.split("/")[1] + ":" + n.split("/")[-1][:-5]] = strike(d)
    return {k: v for k, v in sorted(out.items()) if v}


def _span(v, scale=1):
    """The value of the lowest and of the highest rarity."""
    lo, hi = (v["start"], v["end"]) if isinstance(v, dict) else (v, v)
    return [round(lo * scale, 6), round(hi * scale, 6)]


def elixir(d):
    """What an elixir gives, for how many seconds, and the cooldown of the lowest rarity."""
    out, params = {}, d.get("params", {})
    if "active_ticks" in d:
        out["seconds"] = _span(d["active_ticks"], 1 / 20)
        out["cooldown"] = out["seconds"][1] * 3
    elif "cooldown_ticks" in d:
        out["cooldown"] = d["cooldown_ticks"] / 20
    amount = params.get("amount")
    if params.get("attribute_id", "").endswith("ammo_consume_chance"):
        out["why"] = "shots without ammunition are not counted"
    elif "attribute_id" in params and (not isinstance(amount, dict) or "start" in amount):
        op = {"addition": "+", "multiply_base": "%", "multiply_total": "x"}[params.get("operation", "addition")]
        out["stats"] = [{"attr": label(params["attribute_id"]), "op": op, "v": _span(amount)}]
    if params.get("pool") == "mana":
        out["mana"] = _span(amount)
    if "owned_effects" in d:
        out["effects"] = [[e["id"], _span(e["level"])] for e in d["owned_effects"]]
    if "imbued_trigger" in d:
        out["why"] = "casts the spells you put into it"
    if "actions" in d:
        out["why"] = "how much cooler a repeater runs is not counted"
    return out


def elixirs(pack):
    return {n.split("/")[-1][:-5]: elixir(d) for n, d in pack.read(r"data/superior_additions/consumables/.*\.json$")}


def spells(pack, data):
    ids = {s[0] for s in data["sp"]}
    classes = {}
    for z in pack.jars:
        for n in z.namelist():
            if n.endswith("Spell.class") and "mixin" not in n.lower():
                try:
                    classes[n[:-6]] = ClassFile(z.read(n))
                except (struct.error, IndexError, TypeError):
                    pass
    out, unread = {}, []
    for name, c in sorted(classes.items()):
        parents, p = [], c.parent
        while p in classes and classes[p] not in parents:
            parents.append(classes[p])
            p = classes[p].parent
        facts = spell_facts(c, parents)
        if not facts:
            continue
        own = {i for s in c.strings() for i in ids if i.split(":")[1] == s or i == s}
        spaces = {n for n in {i.split(":")[0] for i in own} if n.replace("_", "") in name.replace("_", "").replace("ironsspellbooks", "irons_spellbooks".replace("_", ""))}
        exact = {i for i in own if i.split(":")[0] in spaces} or own
        if len(exact) != 1:
            unread.append(name.split("/")[-1])
            continue
        out[exact.pop()] = facts
    files = [(n.split("/")[-1][:-5], d) for n, d in pack.read(r"data/superior_lib/superior_spells/.*\.json$")]
    out.update(library_spells(files, out, sorted(i for i in ids if i.startswith("superior_lib:"))))
    return {"spells": out, "unmatched": unread}


def switched_off(d):
    """True for a file that exists only to remove an earlier one."""
    return any(isinstance(c, dict) and c.get("type") == "forge:false" for c in d.get("conditions") or [])


def affixes(pack):
    found = {}
    for n, d in pack.read(r"data/[^/]+/affixes/.*\.json$"):
        ident = n.split("/")[1] + ":" + n.split("/affixes/")[1][:-5]
        if isinstance(d, dict) and switched_off(d):
            found.pop(ident, None)
        elif isinstance(d, dict) and "types" in d:
            found[ident] = d
    for _, d in pack.read(r"data/superior_equipment/orb_progression\.json$"):
        for ident in d.get("excluded_affixes", []):
            found.pop(ident, None)
    out = []
    for ident, d in sorted(found.items()):
        name = pack.names.get("affix." + ident) or words(ident)
        e = {"id": ident, "name": name, "fits": [t.split(":")[-1] for t in d["types"]]}
        if "attribute" in d and isinstance(d.get("values"), dict):
            e["attr"] = label(d["attribute"])
            e["op"] = {"ADDITION": "+", "MULTIPLY_BASE": "%", "MULTIPLY_TOTAL": "x"}[d["operation"]]
            e["values"] = {r: step_range(v) for r, v in d["values"].items()}
        out.append(e)
    return out


def gems(pack):
    found = {}
    for n, d in pack.read(r"data/[^/]+/gems/.*\.json$"):
        ident = n.split("/")[1] + ":" + n.split("/gems/")[1][:-5]
        if isinstance(d, dict) and switched_off(d):
            found.pop(ident, None)
        elif isinstance(d, dict) and "bonuses" in d:
            found[ident] = d
    out = []
    for ident, d in sorted(found.items()):
        name = pack.names.get("item.apotheosis.gem." + ident) or words(ident) + " gem"
        rows = []
        for b in d["bonuses"]:
            cls = b.get("gem_class", {})
            row = {"fits": [t.split(":")[-1] for t in cls.get("types", [])], "on": words(cls.get("key", "any"))}
            single = [b] if "attribute" in b else b.get("modifiers", [])
            row["attrs"] = [{"attr": label(m["attribute"]), "op": {"ADDITION": "+", "MULTIPLY_BASE": "%", "MULTIPLY_TOTAL": "x"}[m["operation"]],
                             "values": {r: step_range(v)[1] for r, v in m["values"].items()}}
                            for m in single if isinstance(m.get("values"), dict) and "operation" in m]
            rows.append(row)
        out.append({"id": ident, "name": name, "unique": bool(d.get("unique")), "bonuses": rows})
    return out


def enchantments(pack):
    levels = enchant_levels(pack.text("config", "apotheosis", "enchantments.cfg"))
    out = []
    for ident, top in sorted(levels.items()):
        key = "enchantment." + ident.replace(":", ".")
        name = pack.names.get(key) or (words(ident) if ident.startswith("minecraft:") else None)  # vanilla names are not in any mod
        if name:
            e = {"id": ident, "name": name, "max": top}
            if text := pack.names.get(key + ".desc"):
                e["text"] = text
            out.append(e)
    return out


def abilities(pack, data):
    folder = r"data/superior_skills/ability_authoring/"
    read = lambda kind: {n.split("/" + kind + "/")[1][:-5]: d for n, d in pack.read(folder + kind + r"/.*\.json$")}
    templates, authored = read("templates"), read("abilities")
    for n, d in pack.read(r"data/[^/]+/tags/mob_effects?/.*\.json$"):
        got = [v if isinstance(v, str) else v["id"] for v in d.get("values", [])]
        GROUPS.setdefault(n.split("/")[1] + ":" + n.split("/")[-1][:-5], []).extend(v for v in got if not v.startswith("#"))
    order = {n: [a["id"] for a in d["abilities"]] for n, d in read("classes").items()}
    unlocks = {n: d.get("weapon_module_unlocks", []) for n, d in read("classes").items()}

    def effects(d):
        out = skill_effects(d, templates, pack.names)
        for e in out:
            if "attr" in e:
                e["attr"] = label(e["attr"])
        return out + [uses(d)] if out and uses(d) else out

    skills, missing = {}, []
    for c in data["cl"]:
        by_name = {slug(i): i for i in order[c["id"]]}
        by_name.update({slug(authored[i].get("node_title", "")): i for i in order[c["id"]] if i in authored})
        for a in c["a"]:
            ident = by_name.get(slug(a[0])) or by_name.get(slug(a[0].replace("&", "and")))
            if ident in authored:
                skills[c["id"] + "/" + a[0]] = effects(authored[ident])
            else:
                missing.append(c["id"] + "/" + a[0])
    by_title = lambda kind: {slug(d.get("node_title", n)): effects(d) for n, d in read(kind).items()}
    return skills, by_title("mastery_effects"), by_title("passive_effects"), unlocks, missing


KEYSTONE_STATS = {"spell power": "Spell power", "max hp": "Max health", "attack speed": "Attack speed", "cast speed": "Cast speed",
                  "blood spell power": "Blood spell power", "spell critical damage": "Spell crit damage", "max mana": "Max mana"}


def passives(pack, data, effects):
    nodes = {n.split("/")[-1][:-5]: d for n, d in pack.read(r"data/superior/skills/traits_mandala_v6/.*\.json$")}
    out, minor = {}, collections.Counter()
    for name, d in nodes.items():
        tags = d.get("tags", [])
        text = d["description"][0].get("text", "") if d["description"] else ""
        attrs = [t.split(":", 1)[1] for t in tags if t.startswith("mandala_presentation_attribute:")]
        if "mandala_kind:minor" in tags:
            if attrs and (b := bonus(text)):
                minor[(next(t.split(":")[1] for t in tags if t.startswith("mandala_tree:")), text, label(attrs[0]), *b)] += 1
            continue
        code = name.split("__")[-1].split("_")[0].upper()
        if code not in out:
            entry = {}
            named = {t.split(":", 1)[1].split("|")[0]: t.split("|", 1)[1] for t in tags if t.startswith("mandala_choice_option:")}
            values = {t.split(":", 1)[1].split("|")[0]: t.split("|", 1)[1] for t in tags if t.startswith("mandala_choice_effect:")}
            about = {t.split(":", 1)[1].split("|")[0]: t.split("|", 1)[1] for t in tags if t.startswith("mandala_choice_presentation_attribute:")}
            choices = [{"name": f"{values[k]} {named[k]}", "attr": label(about[k]), "v": b[0], "op": b[1]}
                       for k in named if k in values and k in about and (b := bonus(values[k]))]
            stats = []
            if attrs and (b := bonus(text)):
                stats.append({"attr": label(attrs[0]), "v": b[0], "op": b[1]})
            if "mandala_kind:keystone" in tags:
                for line in d["description"]:
                    for sign, less, what in re.findall(r"([\d.]+)% (more|less) ([A-Za-z ]+?)(?: and |\.|,|$)", re.sub("§.", "", line.get("text", ""))):
                        if what.strip().lower() in KEYSTONE_STATS:
                            stats.append({"attr": KEYSTONE_STATS[what.strip().lower()], "v": float(sign) / 100 * (1 if less == "more" else -1), "op": "x"})
            if choices:
                entry["choices"] = choices
            if stats:
                entry["stats"] = stats
            out[code] = entry
    known = {}
    for k in data["ks"]:
        entry = dict(out.get(k[0], {}))
        if e := effects.get("mandala_" + slug(k[1])) or effects.get(slug(k[1])):
            entry["effects"] = e
        known[k[0]] = entry
    small = [{"id": slug(f"{tree} {text}"), "tree": tree, "name": text.rstrip("."), "attr": attr, "v": v, "op": op, "max": n}
             for (tree, text, attr, v, op), n in sorted(minor.items())]
    return {"nodes": known, "small": small}


def named_things(text):
    """`{spell:some:id|Name}` as `Name`, and `{definition:some:id}` as `Id`."""
    text = re.sub(r"\{[a-z_]+:[^|{}]*\|([^{}]*)\}", r"\1", text)
    return re.sub(r"\{[a-z_]+:(?:[^{}|]*[:/])?([^{}|:/]+)\}", lambda m: m[1].replace("_", " ").title(), text)


def spell_text(text, spell):
    """A spell upgrade's description, with the numbers of its spell. Numbers the game works out while playing stay `X`."""
    text = named_things(text).replace("%%", "%")
    chances = [t["chance"] for t in (spell.get("passive") or {}).get("triggers", []) if "chance" in t]
    states = [i["action"]["status_effect"] for i in spell.get("impacts", []) if "status_effect" in i.get("action", {})]
    known = {f"trigger_chance_{n}": f"{c * 100:g}%" for n, c in enumerate(chances, 1)}
    if chances:
        known["trigger_chance"] = known["trigger_chance_1"]
    if states and "duration" in states[0]:
        known["effect_duration"] = f"{states[0]['duration']:g}"
    if states and "amplifier_cap" in states[0]:
        known["effect_amplifier_cap"] = f"{states[0]['amplifier_cap'] + 1:g}"
    return re.sub(r"\{([a-z_0-9]+)\}", lambda m: known.get(m[1], "X"), text)


def more_passives(pack, data, effects):
    """The notables that the build guide does not list."""
    listed, taken = {k[1] for k in data["ks"]}, {k[0] for k in data["ks"]}
    spells = {tuple(re.match(r"data/([^/]+)/spell/(.*)\.json$", n).groups()): d for n, d in pack.read(r"data/[^/]+/spell/.*\.json$")}
    plain = lambda t: named_things(re.sub("§.", "", t)).replace("♡", "").replace(" .", ".").strip()
    out = {}
    for path, d in pack.read(r"data/superior/skills/traits_mandala_v6/.*\.json$"):
        file, tags = path.split("/")[-1][:-5], d.get("tags", [])
        name = re.sub(r"^\W+", "", re.sub("§.", "", d["title"]))
        if "mandala_kind:notable" not in tags or name in listed:
            continue
        tagged = lambda key: {t.split(":", 1)[1].split("|")[0]: t.split("|", 1)[1] for t in tags if t.startswith(key + ":")}
        one = lambda key: next((t.split(":", 1)[1] for t in tags if t.startswith(key + ":")), "")
        lines = [re.sub("§.", "", part.get("text", "")) for part in d["description"]]
        attrs = [m[1] for line in lines if (m := re.fullmatch(r"\{attribute:([^|{}]+)\}", line.strip()))]
        texts = [plain(line) for line in lines if line.strip() and not line.strip().startswith("{attribute:")]
        named, values, about = tagged("mandala_choice_option"), tagged("mandala_choice_effect"), tagged("mandala_choice_presentation_attribute")
        # The tree gives most nodes a short code. The others go by their file.
        code = file.split("__")[-1].split("_")[0].upper()
        if not re.fullmatch(r"C?[BVRW][NK]\d+", code) or code in taken:
            code = file
        taken.add(code)
        entry = {"code": code, "name": name, "tree": one("mandala_tree"), "points": sum(d["requirements"][0]["costs"].values())}
        if native := one("mandala_native_spell"):
            space, ident = native.split(":")
            texts = [spell_text(pack.names.get(f"spell.{space}.{ident}.description", ""), spells.get((space, ident), {}))]
        if named and not texts:
            texts = ["Improves " + ", ".join(named.values()) + "."] if about else ["Choose one: " + ", ".join(named.values()) + "."]
        entry["text"] = "\n".join(texts)
        choices = [{"name": f"{values[k]} {named[k]}", "attr": label(about[k]), "v": b[0], "op": b[1]}
                   for k in named if k in values and k in about and (b := bonus(values[k]))]
        if choices:
            entry["choices"] = choices
        elif len(texts) == 1 and len(attrs) == 1 and (b := bonus(texts[0])) and re.fullmatch(r"(\+[\d.]+%? to|[\d.]+% (increased|reduced)) [A-Z][A-Za-z ]*\.", texts[0]) \
                and not re.search(r" (while|when|against|per|if|for) ", texts[0]):
            entry["stats"] = [{"attr": label(attrs[0]), "v": b[0], "op": b[1]}]
        if e := effects.get("mandala_" + slug(name)) or effects.get(slug(name)):
            entry["effects"] = e
        if png := pack.file("assets/{}/{}".format(*d["iconTexture"].split(":"))):
            entry["icon"] = base64.b64encode(png).decode()
        out[code] = entry
    return sorted(out.values(), key=lambda e: (e["tree"], e["name"], e["code"]))


def write(name, value):
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name + ".json"), "w", encoding="utf8", newline="\n") as h:
        json.dump(value, h, ensure_ascii=False, separators=(",", ":"), sort_keys=isinstance(value, dict))
        h.write("\n")


def main(root):
    pack, data = Pack(root), guide()
    write("slots", slots(pack))
    write("curios", curios(pack, data))
    p = parts(pack)
    sp = spells(pack, data)
    skills, mastery, passive, unlocks, missing = abilities(pack, data)
    write("parts", {**p, "class_parts": unlocks})
    write("spells", sp["spells"])
    write("strikes", strikes(pack))
    write("elixirs", elixirs(pack))
    write("core", next(core_stats(d) for n, d in pack.read(r"data/superior_lib/core_attribute_profiles/.*\.json$")))
    write("affixes", affixes(pack))
    write("gems", gems(pack))
    write("enchantments", enchantments(pack))
    write("skills", skills)
    write("mastery", mastery)
    write("passives", passives(pack, data, passive))
    more = more_passives(pack, data, passive)
    # Nodes name their picture by number, so that the browser engine can leave the pictures out.
    pictures = sorted({n["icon"] for n in more if "icon" in n})
    write("passives_more", [{**n, "icon": pictures.index(n["icon"])} if "icon" in n else n for n in more])
    write("passives_pictures", pictures)
    read = [s for s in sp["spells"].values() if s["formula"]]
    print(f"{len(p['modules'])} weapon parts, {len(sp['spells'])} spells ({len(read)} with a damage formula), "
          f"{sum(1 for e in skills.values() if e)} of {len(skills)} skills with effects")
    print("Skills not found:", missing or "none")
    print("Spell classes not matched:", len(sp["unmatched"]))


if __name__ == "__main__":
    main(sys.argv[1])

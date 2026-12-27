// What the engine takes and gives. The same as in src/builder: model.rs, catalog.rs, dps.rs, analysis.rs and rules.rs.

/** `+` adds to the base value, `%` is a share of it, `x` multiplies the total. */
export type Op = '+' | '%' | 'x';
export type Bonus = {attr: string; op: Op; v: number};
/** A bonus from the catalog, with how to write it. */
export type WrittenBonus = Bonus & {text: string};

// The build

export type ClassPick = {
  id: string;
  /** Skill name to rank. */
  skills: Record<string, number>;
  /** Chosen perks as `Skill|Perk`. */
  picks: string[];
  /** One entry per mastery tier: 0 for none, otherwise 1 or 2. */
  mastery: number[];
};
export type Part = {id: string; material: string; slots: Record<string, Part>};
export type Upgrade = {id: string; rarity: string};
export type Enchant = {id: string; level: number};
/** A named item, or a weapon made of parts. */
export type Gear = {item: string; parts: Part | null; affixes: Upgrade[]; gems: Upgrade[]; enchants: Enchant[]};
export type Curio = {slot: string; gear: Gear};
export type SpellPick = {id: string; level: number; hits: number};
export type PassivePick = {code: string; choice: number};
export type Target = {name: string; health: number; armor: number; count: number};
export type Roll = 'low' | 'middle' | 'high';

export type Build = {
  id: string;
  name: string;
  notes: string;
  classes: ClassPick[];
  weapon: Gear;
  offhand: Gear;
  /** Helmet, chestplate, leggings, boots. */
  armor: [Gear, Gear, Gear, Gear];
  curios: Curio[];
  spells: SpellPick[];
  passives: PassivePick[];
  /** Small passive nodes: bonus id to how many are taken. */
  small: Record<string, number>;
  elixirs: string[];
  /** Bonuses typed in by hand. */
  extra: Bonus[];
  /** Situations switched on, by their text. */
  switches: string[];
  stacks: Record<string, number>;
  target: Target;
  roll: Roll;
  exploits: boolean;
};

// What the engine finds out about a build

export type Portion = {name: string; dps: number; share: number; detail: string};
export type Stat = {name: string; value: number; text: string; sources: {from: string; text: string}[]};
export type Situation = {name: string; on: boolean; from: string[]};
export type Stack = {name: string; value: number; average: number | null; kind: 'count' | 'average' | 'rate'};
export type SpellLine = {id: string; name: string; hit: number; hits: number; cast: number; casts: number; dps: number};
export type Report = {
  /** Average over one minute on one target. */
  dps: number;
  /** The same on the whole group. */
  total: number;
  /** Average over the first ten seconds. */
  burst: number;
  parts: Portion[];
  weapon: {name: string; kind: string; hit: number; rate: number; crit_chance: number; crit_damage: number};
  spells: SpellLine[];
  stats: Stat[];
  situations: Situation[];
  stacks: Stack[];
  uncounted: string[];
  no_damage: string[];
  notes: string[];
};
/** `score` goes from 0 to 5. */
export type Rating = {name: string; score: number; why: string};
export type Synergy = {name: string; makers: string[]; users: string[]};
export type Analysis = {ratings: Rating[]; strengths: string[]; weaknesses: string[]; synergies: Synergy[]};
/** `place` is the part of the build it is about, such as `Classes` or `Ring`. */
export type Warning = {place: string; text: string};
/** Points, apart from `power`, which is the Power needed to hold this many classes. */
export type Cost = {skills: number; classes: number; total: number; power: number; passives: number};
export type Evaluation = {report: Report; analysis: Analysis; warnings: Warning[]; cost: Cost};

export type Summary =
  | {id: string; name: string; classes: string[]; dps: number; target: string; damaged?: undefined; failed?: undefined}
  | {id: string; name: string; classes: string[]; dps: null; failed: true; damaged?: undefined}
  | {id: string; damaged: true; failed?: undefined};

/** Where a new choice would go. */
export type Place = {
  kind: 'weapon' | 'offhand' | 'armor' | 'curio' | 'spell' | 'passive' | 'affix' | 'gem' | 'modular' | 'material';
  /** Which armor piece or curio. */
  n?: number;
  /** For affixes, gems, modular weapons and materials: the gear they go on. */
  on?: 'weapon' | 'offhand' | 'armor' | 'curio';
  rarity?: string;
  /** For materials: the slot keys that lead to the part, or the whole weapon at once. */
  path?: string[];
  whole?: boolean;
  /** For modular weapons: what to make them of. */
  material?: string;
};

// The catalog

type Icon = number | null;
export type Item = {
  id: string; name: string; mod: string; category: string; kind: string;
  damage: number | null; speed: number | null; armor: number; toughness: number; knockback: number;
  stats: WrittenBonus[]; text: string; sources: string[]; slots: string[]; icon: Icon;
};
/** The same at every level, or `[start, step]`. */
export type Grow = number | [number, number];
export type Formula = Record<'add' | 'power' | 'level' | 'weapon' | 'mult' | 'school' | 'echo' | 'blade' | 'times', Grow>;
export type Spell = {
  id: string; name: string; school: string; max: number; cooldown: number | null; mana: number | null; mana_per_level: number;
  cast_ticks: number; cast: string; text: string; mod: string; icon: Icon; base: number; per: number;
  formula: Formula | null; more: Formula[]; kind: string;
};
export type Effect = {
  kind: string; v: number[]; for: string; when: string; perk: string; stack: string; spell: string; level: number[]; on: string;
  cooldown: number | number[] | null; attr: string; op: Op; linked: boolean; effect: string; name: string; stacks: number[]; max: number[];
  seconds: number[]; mode: 'stack' | 'level' | 'own' | 'time'; self: boolean; share: number[]; by: string[]; weapon: boolean;
};
export type Perk = {name: string; text: string; rank: number; choice: boolean};
export type Skill = {
  name: string; text: string; kind: string; requires: string; ranks: string[]; perks: Perk[]; choices: string[]; icon: Icon;
  effects: Effect[]; harmless: boolean;
  /** The rank and the perks of which one is chosen there. */
  options: [rank: number, names: string[]][];
};
export type Mastery = {name: string; text: string; effects: Effect[]};
export type Class = {
  id: string; name: string; weapon: string; lock: string; role: string; pitch: string; tags: string; skills: Skill[];
  techniques: [name: string, text: string][]; mastery: Mastery[][]; pairs: [classId: string, why: string][];
  strengths: string[]; watch_out: string[];
};
export type PartKind = {
  name: string; in: string[]; materials: string[]; attrs: [attr: string, op: Op, formula: string][];
  fire: Record<string, Record<string, unknown>>; slots: {key: string; name: string; fits: string[]}[]; size: number; two_handed: boolean;
};
export type Material = {id: string; name: string; hardness: number; density: number; flexibility: number; groups: string[]; icon: Icon};
/** By rarity: one number, or the lowest and the highest roll. */
export type Affix = {
  id: string; name: string; fits: string[]; attr: string; op: Op;
  values: Record<string, number | [number, number]>; text: Record<string, string>;
};
export type Gem = {id: string; name: string; unique: boolean; bonuses: {fits: string[]; on: string; attrs: Affix[]}[]};
export type EnchantKind = {id: string; name: string; max: number; text: string};
export type EnchantEffect = {for: string; flat: number; base: number; more: number; burn: number; when: string};
export type PassiveNode = {
  code: string; name: string; tree: string; keystone: boolean; points: number; text: string; conflicts: string[]; icon: Icon;
  choices: (WrittenBonus & {name: string})[]; stats: WrittenBonus[]; effects: Effect[];
};
export type SmallNode = WrittenBonus & {id: string; tree: string; name: string; max: number};
export type Weapon = {id: string; name: string; group: string; hands: number; part: Part; classes: string[]};
export type Starter = {class: string; name: string; role: string; combo: [classId: string, why: string][]; why: string};
export type Mechanic = {name: string; makers: [classId: string, skills: string[]][]; users: [classId: string, skills: string[]][]};

export type Catalog = {
  items: Item[];
  spells: Spell[];
  classes: Class[];
  parts: Record<string, PartKind>;
  roots: string[];
  materials: Material[];
  affixes: Affix[];
  gems: Gem[];
  enchants: EnchantKind[];
  enchant_effects: Record<string, EnchantEffect>;
  passives: PassiveNode[];
  small: SmallNode[];
  elixirs: {id: string; name: string; icon: Icon}[];
  pets: {name: string; damage: number; spirit: number; tier: number}[];
  sets: {id: string; items: string[]; why: string}[];
  starters: Starter[];
  default_slots: Record<string, number>;
  class_parts: Record<string, string[]>;
  core: [stat: string, raises: string, points: number, amount: number, op: Op][];
  mechanics: Mechanic[];
  targets: Target[];
  rarities: string[];
  weapons: Weapon[];
  attributes: string[];
};

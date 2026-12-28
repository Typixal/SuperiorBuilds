// The lists that tools/site-data.mjs works out in advance, so that a page needs neither the engine nor its catalog.

type Icon = number | null;
export type BuildKind = 'class' | 'pair' | 'mechanic' | 'guide';

/** What a build page shows, also for a build that came in a link. See `sheetOf` in data/sheet.ts. */
export type BuildSheet = {
  /** Class ids, the main class first. */
  classes: string[];
  dps: number;
  /** What the damage is counted against. */
  target: string;
  exploits?: true;
  cost: {points: number; passives: number; power: number};
  strengths: string[];
  weaknesses: string[];
  ratings: {name: string; score: number; why: string}[];
  /** What does the most damage, with its share from 0 to 1. */
  parts: {name: string; share: number}[];
  /** `id` is null for a weapon made of parts, and `parts` are those the player chose for it. */
  gear: {slot: string; name: string; id: string | null; icon: Icon; parts: string[]; gems: {name: string; id: string; rarity: string}[]; affixes: {name: string; rarity: string}[]; enchants: string[]}[];
  /** `picks` are the choices inside a skill. */
  skills: {class: string; list: {name: string; rank: number; icon: Icon; picks: string[]}[]; mastery: string[]}[];
  spells: {name: string; id: string; level: number; icon: Icon}[];
  passives: {name: string; id: string; tree: string; keystone: boolean; points: number; icon: Icon; text: string; choice?: string}[];
  /** Small passive nodes, such as "3 × +0.1 to Pet Armor". */
  small: string[];
  elixirs: {name: string; icon: Icon}[];
  /** Only there if the build has some. `extra` are stats typed in by hand, such as "+20% Attack damage". */
  pets?: string[];
  extra?: string[];
};

export type ReadyBuild = BuildSheet & {
  /** Its number for `readyBuild` in engine/client.ts. */
  n: number;
  slug: string;
  name: string;
  kind: BuildKind;
  /** Only for guide builds: the name by which settings.json can hide it, and what the guide leaves open. */
  guide?: string;
  notes?: string;
  why: string[];
};

export type ClassCard = {
  id: string;
  name: string;
  color: string;
  role: string;
  weapon: string;
  /** Who can play it. Empty if everyone can. */
  lock: string;
  pitch: string;
  tags: string[];
  icons: number[];
  strengths: string[];
  watchOut: string[];
  weaponKind: string;
  /** The address of its ready build, which is also what "Start as" opens. */
  build: string;
  starter: {name: string; why: string};
};

export type SkillNumbers = {
  kind: string;
  icon: Icon;
  /** The skill it needs, or nothing. */
  requires: string;
  text: string;
  bullets: string[];
  /** A value at ranks 1 to 5. Empty where the pack does not say it or the effect starts later. */
  values: {label: string; ranks: string[]}[];
  extras: {rank: number; name: string; text: string; more: string[]}[];
  choices: {rank: number; options: string[]}[];
  choiceTexts: string[];
  /** DPS added at ranks 1 to 5 in the ready build of the class. Null if it changes nothing. */
  gains: number[] | null;
  notes: string[];
};
export type ClassNumbers = {
  /** The average of each rating over all classes. */
  average: number[];
  classes: Record<string, {
    /** The class alone, in the gear of its ready build. */
    dps: number;
    place: number;
    /** How many of its skills change the DPS. */
    counted: number;
    ratings: {name: string; score: number; why: string}[];
    /** In the order of the path. */
    skills: Record<string, SkillNumbers>;
    /** Five pairs, of which a player picks one each. */
    mastery: {name: string; text: string}[][];
    /** Classes that go well with it, and why. */
    pairs: [classId: string, why: string][];
    /** Its ready build. */
    ready: {name: string; dps: number; points: number; classes: string[]};
  }>;
};

/** What the guides say about each class, apart from its numbers. */
export type ClassTexts = {
  classes: Record<string, {
    /** How to play it, step by step. */
    steps: string[];
    /** Good first skills. */
    first: string[];
    /** The end of "Pick it if". */
    pick: string;
    /** What it is about, such as "Bleeding". */
    about: string[];
    technique: [name: string, text: string][];
    /** The skills that name the weapon of the class. */
    named: string[];
    /** Effects, each with the skills that create it or pay it off. */
    creates: [effect: string, skills: string[]][];
    uses: [effect: string, skills: string[]][];
    pairs: [classId: string, why: string][];
    /** For its ready build. `points` is the cost of the skills in `order` at rank 1 and at rank 5, with the ones in `between`. */
    build: {steps: string[]; weak: string; order: string[]; points: [first: number, fifth: number]; between: string[]};
    /** Classes to add, in order, and what a player with access takes in place of the last one. */
    more: {id: string; power: number; points: number; why: string}[];
    swap: {id: string; why: string}[];
    /** What the main part of its weapon gives in each material. */
    material: {what: string; rows: [name: string, value: number][]} | null;
    armor: {items: string[]; why: string};
    otherArmor: {items: string[]; why: string};
    otherWeapons: string[];
  }>;
  /** The five builds of two classes. `slug` is the ready build. */
  pairs: {slug: string; name: string; classes: string[]; tag: string; why: string[]; bosses: string; weak: string; weapon: string; choices: string; stages: {name: string; points: number; lines: string[]}[]}[];
  items: Record<string, {name: string; icon: Icon; kind: string}>;
};

/** What the guides show from the data. */
export type GuideData = {
  items: Record<string, {name: string; icon: Icon; kind: string; text: string; sources: string[]; damage: number | null; speed: number | null; armor: number}>;
  /** The keystones and the larger notables. `conflicts` are names. */
  tree: {code: string; name: string; tree: string; keystone: boolean; points: number; text: string; icon: Icon; conflicts: string[]}[];
};

/** Ids to the ready builds that use them. A skill is `class|Skill`. */
export type Usage = Record<'items' | 'spells' | 'passives' | 'skills' | 'gems' | 'affixes' | 'enchantments' | 'materials', Record<string, string[]>>;

/** Text between backticks is code. */
export type CommandGroup = {
  title: string;
  text: string;
  commands: {command: string; text: string; careful?: true}[];
  steps?: string[];
  note?: string;
  table?: {title: string; text: string; head: string[]; rows: string[][]};
};
export type Commands = {
  intro: string[];
  groups: CommandGroup[];
  avoid: {title: string; text: string; items: string[]};
  /** By class: the name of a skill to its id. Classes that the pack marks as preview are missing. */
  skills: Record<string, Record<string, string>>;
};

/** What the first pages need: also how much there is of each kind in the database, and a picture for it where it has some. */
export type Start = {weapons: {name: string; icon: number; color: string}[]; counts: Record<EntryType, number>; pictures: Partial<Record<EntryType, number>>};
export type EntryType = keyof Usage | keyof Tables;

/** Two lists of the database that are not in the engine's catalog. */
export type Tables = {
  /** Rules that change the damage, as the pack's files write them. */
  multipliers: {name: string; group: string; kind: string; rule: string}[];
  /** `id` is the one of the spell. */
  beams: {id: string; effect: string}[];
};

export type Term = {name: string; type: string; text: string; /** Longer names of something else that hold it. */ not?: string[]};

export type SearchType = 'items' | 'spells' | 'skills' | 'passives' | 'classes' | 'builds' | 'gems' | 'affixes' | 'enchantments' | 'materials' | 'commands' | 'terms';
/** `key` is the id, or what its address needs. `guide` is only on guide builds: the name by which settings.json can hide it. */
export type SearchRow = [name: string, sub: string, icon: Icon, key: string, guide?: string];

export type Files = {
  start: Start;
  classes: ClassCard[];
  builds: ReadyBuild[];
  'class-numbers': ClassNumbers;
  'class-texts': ClassTexts;
  guides: GuideData;
  usage: Usage;
  commands: Commands;
  terms: Term[];
  tables: Tables;
  search: Record<SearchType, SearchRow[]>;
};

/** What the owner of the site can switch off. See `guideShown` and `pageShown` in engine/logic.js. */
export type Settings = {hideGuideBuilds?: boolean | string[]; hideGuidePages?: boolean | string[]};

const files = new Map<string, Promise<unknown>>();
const failed = (why: string) => Error(`This list could not be loaded${why}. Check your connection and try again.`);

/** Reads a list. Each is fetched once. */
export function load<N extends keyof Files>(name: N): Promise<Files[N]> {
  if (!files.has(name)) files.set(name, fetch(`/data/${name}.json`).catch(() => { throw failed(''); }).then(answer => {
    if (!answer.ok) throw failed(` (${answer.status})`);
    return answer.json();
  }).catch(error => {
    files.delete(name);
    throw error;
  }));
  return files.get(name) as Promise<Files[N]>;
}

let settings: Promise<Settings | null> | undefined;
/** The settings of the site, or null if they cannot be read. Then everything that can be hidden is hidden. */
export function loadSettings(): Promise<Settings | null> {
  return settings ??= fetch('/settings.json', {cache: 'no-cache'}).then(answer => answer.ok ? answer.json() : null).catch(() => null);
}

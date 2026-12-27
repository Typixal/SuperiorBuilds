// The lists of the database, in one form for all kinds.
import {gemTexts, itemNote, itemText} from '../../data/gear';
import type {EntryType, Tables} from '../../data/load';
import {manaAt, named, passiveDetails, passiveKind, schoolOf} from '../../data/picks';
import {fold} from '../../engine/logic.js';
import type {Catalog, Item} from '../../engine/types';
import {byGain, type Choice} from '../Builder/choices';
import {rankLines, skillText} from '../Builder/skills';

export type Fact = [name: string, value: string];
export type Entry = {
  /** As the address, the search and `Usage` name it. */
  id: string;
  name: string; icon: number | null;
  sub: string;
  /** The filters it falls under. */
  groups: string[];
  facts: Fact[];
  /** What to set side by side, where that is not the facts. */
  compare?: Fact[];
  /** Its text. A list inside stands for the points of a list. */
  text: (string | string[])[];
  /** `fold` is for what only some want to read. */
  lists: {title?: string; lines: string[]; fold?: boolean}[];
  /** Written like code. */
  code?: string;
  /** One line about it, for the table. */
  note: string;
};
type Column = {name: string; /** Words, which stand at the left. `long` are whole sentences. */ look?: 'left' | 'long'; of: (entry: Entry) => string | undefined};
type Type = {
  name: string;
  text: string;
  /** For "12 of 91 rules". */
  many: string;
  /** The name of the filter. */
  group: string;
  columns: Column[];
  /** Facts to sort by, highest first. */
  sorts?: string[];
  /** Below the title, where no change in DPS is shown. */
  about?: string;
};

const factOf = (name: string) => (entry: Entry) => entry.facts.find(([n]) => n === name)?.[1];
const fact = (name: string, title = name, look?: Column['look']): Column => ({name: title, look, of: factOf(name)}), note = (name: string): Column => ({name, look: 'long', of: e => e.note});

/** In the order of the pages. */
export const TYPES: Record<EntryType, Type> = {
  items: {name: 'Items', many: 'items', text: 'Weapons, armor, curios and tools', group: 'Kind', columns: [fact('Damage'), fact('Speed')], sorts: ['Damage', 'Armor']},
  spells: {name: 'Spells', many: 'spells', text: 'Damage, cooldown and mana', group: 'School', columns: [fact('Cooldown'), fact('Mana at max level', 'Mana')]},
  passives: {name: 'Passives', many: 'passives', text: 'Keystones and notables from the tree', group: 'Tree', columns: [note('What it does'), fact('Points')]},
  skills: {name: 'Skills', many: 'skills', text: 'Every skill of all 24 classes', group: 'Class', columns: [fact('Type', 'Type', 'left'), fact('Needs', 'Needs', 'left')]},
  gems: {name: 'Gems', many: 'gems', text: 'What each does at mythic', group: 'Goes in', columns: [note('At mythic')], about: 'What each gem does, by what it goes into.'},
  affixes: {name: 'Affixes', many: 'affixes', text: 'What each adds at every rarity', group: 'Goes on', columns: [note('What it adds, at its highest rarity')], about: 'What each affix adds at every rarity.'},
  enchantments: {name: 'Enchants', many: 'enchants', text: 'Levels and effects', group: 'Mod', columns: [note('What it does'), fact('Max level')], about: 'What each enchantment does, and how high it goes.'},
  materials: {name: 'Materials', many: 'materials', text: 'Hardness, density and flexibility', group: 'Kind', columns: [fact('Hardness'), fact('Density'), fact('Flexibility')], sorts: ['Hardness', 'Density', 'Flexibility'], about: 'What modular weapons can be made of.'},
  multipliers: {
    name: 'Damage multipliers', many: 'rules', text: 'Rules that raise or lower damage', group: 'Group', columns: [fact('Kind', 'Kind', 'left')],
    about: 'Rules as written in the files of Superior v2.0.4. Increases add together; "more" and "multiply" are separate multipliers. A $name is a value set elsewhere in the same file.',
  },
  beams: {name: 'Greater Beams', many: 'beams', text: 'One strong beam spell for each school', group: 'School', columns: [fact('Effect on hit', 'Effect on hit', 'left')], about: 'All 12 have the same damage numbers. Only school and side effect differ.'},
};
export const isType = (type = ''): type is EntryType => Object.hasOwn(TYPES, type);

/** Mods that have enchantments but neither items nor spells in the lists. */
const MODS: Record<string, string> = {
  alexsmobsinteraction: "Alex's Mobs Interaction", ba_bt: 'Brass-Amber BattleTowers', cardiac: 'Cardiac', cofh_core: 'CoFH Core', combatroll: 'Combat Roll', grapplemod: 'Grappling Hook Mod', illusioner: 'The Illusioner',
  more_rpg_classes: 'More RPG Library', obscure_api: 'Obscure API', spell_engine: 'Spell Engine', spell_power: 'Spell Power Attribute', vag: 'Vanilla Animated Guns', yigd: "You're in Grave Danger",
};
const only = (facts: [string, string | number | null | undefined | false][]): Fact[] => facts.flatMap(([name, value]): Fact[] => value === null || value === undefined || value === false || value === '' ? [] : [[name, String(value)]]);
const lines = (text: string) => text.split('\n').map(l => l.trim()).filter(Boolean);
const kindOf = ({kind, category}: Item) => kind === 'Other' ? category : kind;
/** "Found in chests: A" and "Found in chests: B" as one line. */
function sources(all: string[]): string[] {
  const by = new Map<string, string[]>();
  for (const line of all) {
    const [, how, where] = line.match(/^(.+?): (.+)$/) ?? [, line, ''];
    by.set(how!, [...by.get(how!) ?? [], ...where ? [where.replace(/\s+/g, ' ')] : []]);
  }
  return [...by].map(([how, where]) => where.length ? `${how}: ${where.join(', ')}` : how);
}
/** "Helmet: +1 Luck" as a fact. */
const split = (line: string): Fact => { const at = line.indexOf(': '); return [line.slice(0, at), line.slice(at + 2)]; };
/** The text of an extra or a choice in a skill, with what it does at higher ranks. */
const perkText = (text: string) => text.split('\n').flatMap(line => { const ranks = rankLines(line); return ranks.length ? ranks.map(r => `Rank ${r.rank}: ${r.text}`) : [line.replace(/^\s*▸\s*/, '').trim()]; }).filter(Boolean).map((line, n, all) => n < all.length - 1 && !/[.!?:]$/.test(line) ? `${line}.` : line).join(' ');
const listed = (...lists: Entry['lists']) => lists.filter(l => l.lines.length);

const makers: Record<EntryType, (catalog: Catalog, tables: Tables) => Entry[]> = {
  items: ({items}) => items.map(item => ({
    id: item.id, name: item.name, icon: item.icon, sub: `${kindOf(item)}, ${item.mod}`, groups: [kindOf(item)], note: itemNote(item),
    facts: only([['Damage', item.damage], ['Speed', item.speed], ['Armor', item.armor || null], ['Toughness', item.toughness || null], ['Knockback resistance', item.knockback ? `${item.knockback}%` : null]]),
    text: lines(itemText(item.text)), lists: listed({lines: item.stats.map(s => s.text)}, {title: 'How to get it', lines: sources(item.sources)}),
  })),
  spells: ({spells}) => spells.map(spell => ({
    id: spell.id, name: spell.name, icon: spell.icon, sub: `${spell.school ? `${schoolOf(spell)} spell` : 'Spell'}, ${spell.mod}`, groups: [schoolOf(spell)], note: spell.text,
    facts: only([['Cooldown', spell.cooldown !== null && `${spell.cooldown}s`], ['Mana at max level', manaAt(spell, spell.max)], ['Max level', spell.max || null], ['Cast', spell.cast]]),
    text: lines(spell.text), lists: [],
  })),
  passives: ({passives}) => passives.map(node => {
    const text = passiveDetails(node);
    return {id: node.code, name: node.name, icon: node.icon, sub: passiveKind(node), groups: [named(node.tree)], note: text, facts: only([['Points', node.points], ['Type', node.keystone ? 'Keystone' : 'Notable']]), text: lines(text), lists: []};
  }),
  skills: ({classes}) => classes.flatMap(c => c.skills.map((s): Entry => ({
    id: `${c.id}|${s.name}`, name: s.name, icon: s.icon, sub: `${c.name} skill`, groups: [c.name], note: s.text, facts: only([['Type', s.kind], ['Needs', s.requires]]), text: skillText(s.text),
    lists: listed(
      {title: 'At each rank', lines: s.ranks.flatMap(rankLines).map(l => `${l.rank}: ${l.text}`)},
      {title: 'Extras', lines: s.perks.filter(p => !p.choice).map(p => `${p.name}, from rank ${p.rank}: ${perkText(p.text)}`)},
      ...s.options.map(([rank, names]) => ({title: `Pick one, from rank ${rank}`, lines: names.map(name => {
        const perk = s.perks.find(p => p.name === name && p.rank === rank) ?? s.perks.find(p => p.name === name);
        return perk ? `${name}: ${perkText(perk.text)}` : name;
      })})),
    ),
  }))),
  gems: ({gems, rarities}) => gems.map(gem => {
    const texts = gemTexts(gem, rarities), has = (b: typeof gem.bonuses[number]) => b.attrs.some(a => Object.keys(a.text).length > 0), blank = gem.bonuses.filter(b => !has(b)).map(b => b.on);
    const mythic = gem.bonuses.flatMap(b => { const does = b.attrs.map(a => a.text.mythic).filter(Boolean); return does.length ? [`${b.on}: ${does.join(', ')}`] : []; });
    const nothing = 'The pack data has no numbers for what this gem does.';
    return {
      id: gem.id, name: gem.name, icon: null, sub: gem.unique ? 'Unique gem' : 'Gem', groups: [...new Set(gem.bonuses.flatMap(b => b.fits.map(named)))], facts: [], compare: mythic.map(split), note: mythic.join('. ') || nothing,
      text: !gem.bonuses.some(has) ? [nothing] : blank.length ? [`The pack data has no numbers for what it does here: ${blank.join(', ')}.`] : [],
      lists: listed({title: 'At mythic', lines: mythic}, {title: 'At every rarity', fold: true, lines: rarities.flatMap(r => texts[r] ? [`${named(r)}: ${texts[r]}`] : [])}),
    };
  }),
  affixes: ({affixes, rarities}) => affixes.map(affix => {
    // Some always give the same: "+1 to +1".
    const adds = (r: string) => affix.text[r]!.replace(/^(\S+) to \1(?= )/, '$1');
    const by = rarities.filter(r => affix.text[r]), lines = by.map(r => `${named(r)}: ${adds(r)}`);
    return {id: affix.id, name: affix.name, icon: null, sub: affix.attr, groups: affix.fits.map(named), facts: [], compare: lines.map(split), text: [], note: adds(by.at(-1)!), lists: [{title: 'At every rarity', lines}]};
  }),
  enchantments: ({enchants, items, spells}) => {
    const mods = {...MODS, ...Object.fromEntries([...spells, ...items].map(x => [x.id.split(':')[0]!, x.mod]))};
    return enchants.map(e => {
      const id = e.id.split(':')[0]!, mod = mods[id] ?? named(id);
      return {id: e.id, name: e.name, icon: null, sub: mod, groups: [mod], facts: only([['Max level', e.max]]), text: e.text ? lines(e.text) : ['The pack files list no effect for this enchantment.'], note: e.text, lists: []};
    });
  },
  materials: ({materials}) => materials.map(m => {
    const groups = m.groups.length ? m.groups.map(named) : ['Other'];
    return {id: m.id, name: m.name, icon: m.icon, sub: groups.join(', '), groups, facts: only([['Hardness', m.hardness], ['Density', m.density], ['Flexibility', m.flexibility]]), text: [], note: '', lists: []};
  }),
  multipliers: ({passives, classes}, {multipliers}) => {
    const icons = new Map([...classes.flatMap(c => c.skills), ...passives].map(x => [fold(x.name), x.icon]));
    // Some have more than one rule, so they are told apart by their place.
    return multipliers.map(({name, group, kind, rule}, n) => ({id: `${fold(name).replace(/ /g, '-')}-${n + 1}`, name, icon: icons.get(fold(name)) ?? null, sub: `${group}, ${kind}`, groups: [group, kind], facts: [['Group', group], ['Kind', kind]], text: [], note: rule, code: rule, lists: []}));
  },
  beams: (catalog, {beams}) => {
    const spells = new Map(makers.spells(catalog, {} as Tables).map(e => [e.id, e]));
    return beams.map(({id, effect}) => {
      const spell = spells.get(id)!;
      return {...spell, facts: [['Effect on hit', effect], ...spell.facts], lists: [{title: 'Id', lines: [id]}]};
    });
  },
};
export const entriesOf = (type: EntryType, catalog: Catalog, tables: Tables): Entry[] => makers[type](catalog, tables);

/** The columns of the table. Items have other ones for armor and for curios. */
export function columnsFor(type: EntryType, list: Entry[]): Column[] {
  if (type !== 'items' || list.some(factOf('Damage'))) return TYPES[type].columns;
  return list.some(factOf('Armor')) ? [fact('Armor'), fact('Toughness')] : [note('What it does')];
}

const texts = new WeakMap<Entry, string>();
function textOf(entry: Entry): string {
  let text = texts.get(entry);
  if (text === undefined) texts.set(entry, text = fold([entry.name, entry.sub, entry.note, ...entry.text.flat(), ...entry.lists.flatMap(l => l.lines), entry.code].join(' ')));
  return text!;
}
/** What fits the search and the group, in the wanted order. Without one the most damage comes first, or the name if nothing is ranked. */
export function sift(type: EntryType, all: Entry[], f: {q: string; group: string; sort: string}, worth: Map<string, Choice>, used: Record<string, string[]>): Entry[] {
  const words: string[] = fold(f.q.trim()).split(/\s+/).filter(Boolean), has = (text: string) => words.every(w => text.includes(w));
  const list = all.filter(e => (!f.group || e.groups.includes(f.group)) && has(textOf(e)));
  // The whole name comes first, then what has the words in its name, then what only has them elsewhere.
  const called = new Map(words.length ? list.map(e => { const name = fold(e.name); return [e, name === words.join(' ') ? 2 : has(name) ? 1 : 0]; }) : []);
  const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name), by = TYPES[type].sorts?.find(name => name.toLowerCase() === f.sort);
  const number = (e: Entry) => Number(factOf(by!)(e) ?? -1), uses = (e: Entry) => used[e.id]?.length ?? 0;
  const gain = (a: Entry, b: Entry) => { const x = worth.get(a.id), y = worth.get(b.id); return x && y ? byGain(x, y) : Number(!x) - Number(!y); };
  const order = by ? (a: Entry, b: Entry) => number(b) - number(a) : f.sort === 'used' ? (a: Entry, b: Entry) => uses(b) - uses(a) : f.sort === 'name' || !worth.size ? () => 0 : gain;
  return list.sort((a, b) => (called.get(b) ?? 0) - (called.get(a) ?? 0) || order(a, b) || byName(a, b));
}

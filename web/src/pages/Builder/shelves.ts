// What the item browser shows: everything for one place for gear, or all spells, or all passives.
import {manaAt, passiveText} from '../../data/picks';
import type {Build, Catalog, Place} from '../../engine/types';
import {choicesFor, factsOf, GROUPS, placesOf, type Choice, type Gains} from './choices';
import {pickChoices, PICKS, takeOut, type PickKind} from './picks';
import {browseTitle, gearIn, inHand, slotAt} from './slots';

export type Column = {name: string; /** Words, which stand at the left. `long` are whole sentences. */ look?: 'left' | 'long'; of: (choice: Choice) => string | number | null | undefined};
export type Shelf = {
  /** Names the list, and what is on trial in it. */
  key: string;
  name: string; text: string; back: {to: string; name: string};
  /** The small line above what is open in a sheet. */
  over: string;
  one: string;
  /** What to rank, and what these rankings say about each choice. */
  places: Place[];
  choices: (catalog: Catalog, gains: (Gains | undefined)[]) => Choice[];
  /** The name of the filter by group and the order of the groups, those that are not in it last. */
  groups: {name: string; order: string[]};
  /** The name of the filter by `mod`. */
  mods: {name: string; any: string};
  sorts: Record<string, string>;
  /** What the search looks at. */
  search: {name: string; of: (choice: Choice) => string};
  columns: Column[];
  /** What is chosen takes the place of what is there. Otherwise it is added to a list. */
  swaps: boolean;
  /** Takes a choice out of the build. */
  remove: {name: string; run: (build: Build, choice: Choice) => void};
  note?: string;
};

const effects = new WeakMap<object, string>();
/** The bonuses of an item and what it does, or what a spell does. */
function effectOf(choice: Choice): string {
  const what = choice.item ?? choice.spell;
  if (!what) return '';
  const known = effects.get(what);
  if (known !== undefined) return known;
  const text = [...choice.item?.stats.map(s => s.text) ?? [], factsOf(choice).text].join(' ');
  effects.set(what, text);
  return text;
}
const NAMED = {name: 'Name, mod or effect', of: (c: Choice) => `${c.name} ${c.mod} ${c.kind} ${effectOf(c)}`}, MODS = {name: 'Mod', any: 'Any mod'}, BEST = {best: 'Best for this build'}, NAME = {name: 'Name'};

function gearShelf(build: Build, at: string | null): Shelf {
  const slot = slotAt(build, at), hand = inHand(slot), armor = slot.on === 'armor', gear = gearIn(build, slot);
  return {
    key: `${slot.key} item`, ...browseTitle(slot), back: {to: `/build/gear?slot=${slot.key}`, name: 'gear'}, over: slot.label, one: slot.on === 'weapon' ? 'weapon' : 'item',
    places: placesOf(build, slot), choices: (catalog, [gains]) => choicesFor(catalog, build, slot, gains),
    groups: {name: 'Kind', order: GROUPS}, mods: MODS, sorts: {...BEST, ...(hand && {damage: 'Base damage'}), ...(armor && {armor: 'Armor'}), ...NAME}, search: NAMED,
    columns: hand ? [{name: 'Kind', look: 'left', of: c => c.kind}, {name: 'Damage', of: c => c.item?.damage}, {name: 'Speed', of: c => c.item?.speed}]
      : armor ? [{name: 'Armor', of: c => c.item?.armor}, {name: 'Toughness', of: c => c.item?.toughness}] : [{name: 'What it does', look: 'long', of: c => c.note}],
    swaps: true, remove: {name: 'Take off', run: b => { const g = gearIn(b, slot); g.item = ''; g.parts = null; }},
    note: gear.gems.length + gear.affixes.length > 0 ? 'Your gems and affixes move over with a swap.' : undefined,
  };
}
function pickShelf(build: Build, of: PickKind): Shelf {
  const {one, name, place} = PICKS[of], both = {
    key: `${of} add`, name, text: `Every ${one} in the pack, ranked for this build.`, back: {to: `/build/${of}`, name: of as string}, over: name, one,
    places: [place], choices: (catalog: Catalog, [gains]: (Gains | undefined)[]) => pickChoices(of, catalog, build, gains),
    sorts: {...BEST, ...NAME}, swaps: false, remove: {name: 'Take out', run: (b: Build, {id}: Choice) => takeOut(b, of, id)},
  };
  return of === 'spells' ? {
    ...both, groups: {name: 'School', order: []}, mods: MODS, search: {...NAMED, name: 'Name, school or effect'},
    columns: [{name: 'School', look: 'left', of: c => c.kind}, {name: 'Cooldown', of: ({spell}) => spell?.cooldown == null ? null : `${spell.cooldown}s`}, {name: 'Mana', of: ({spell}) => spell && manaAt(spell, spell.max)}],
  } : {
    ...both, groups: {name: 'Tree', order: []}, mods: {name: 'Cost', any: 'Any cost'}, search: {name: 'Name or effect', of: c => `${c.name} ${c.kind} ${c.node ? passiveText(c.node) : ''}`},
    columns: [{name: 'What it does', look: 'long', of: c => c.note}, {name: 'Points', of: c => c.node?.points}],
  };
}
/** `at` names the place for gear. */
export const shelfOf = (build: Build, of: 'gear' | PickKind, at: string | null): Shelf => of === 'gear' ? gearShelf(build, at) : pickShelf(build, of);

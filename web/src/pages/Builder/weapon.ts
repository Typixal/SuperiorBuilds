// What a slot for a weapon shows: the side that is open, and the shapes, materials and parts to choose from.
import {BASIC, basesFor, doesOf, materialsOf, partName, samePart, withBase, withPart, type PlaceIn} from '../../data/parts';
import {fold, weaponGroups, withMaterial} from '../../engine/logic.js';
import type {Catalog, Gear, Material, Part, Weapon} from '../../engine/types';
import type {Gains} from './choices';
import {inHand, type Slot} from './slots';

/** The steps of a modular weapon, or the ready-made ones. The address names them so. */
export type Make = 'shape' | 'material' | 'parts' | 'ready';
const MAKES = ['shape', 'material', 'parts', 'ready'] satisfies Make[];

/** Which side of the slot is open. `ask` is the question that an empty weapon slot starts with. Null where only finished items fit. */
export function makeOf(slot: Slot, gear: Gear, asked: string | null): Make | 'ask' | null {
  if (!inHand(slot)) return null;
  const make = MAKES.find(m => m === asked);
  if (make) return make === 'parts' && !gear.parts ? 'shape' : make;
  return gear.parts ? 'shape' : gear.item || slot.on === 'offhand' ? 'ready' : 'ask';
}

/** One weapon to start with for each class. Classes with the same one share it. */
export function classWeapons(catalog: Catalog, ids: string[]): {weapon: Weapon; classes: string[]}[] {
  const all: {weapon: Weapon; classes: string[]}[] = [];
  for (const id of ids) {
    const known = catalog.classes.find(c => c.id === id), able = known ? catalog.weapons.filter(w => w.classes.includes(known.name)) : [];
    const weapon = able.find(w => known!.weapon.startsWith(w.name)) ?? able[0], there = all.find(w => w.weapon === weapon);
    if (there) there.classes.push(known!.name);
    else if (weapon) all.push({weapon, classes: [known!.name]});
  }
  return all;
}

const shown = (gain?: number) => gain === undefined ? -Infinity : Math.round(gain);
const byGain = (gains: Gains | undefined) => (a: {id: string; name: string}, b: {id: string; name: string}) => gains ? shown(gains[b.id]) - shown(gains[a.id]) || a.name.localeCompare(b.name) : 0;

/** The shapes that match, in groups. Those for the own classes come first, then the group with the best shape. */
export function shapeGroups(catalog: Catalog, classes: string[], gains: Gains | undefined, text: string, kind: string): {name: string; list: Weapon[]}[] {
  const words = fold(text.trim()).split(/\s+/), found = catalog.weapons.filter(w => (!kind || w.group === kind) && words.every((word: string) => fold(`${w.name} ${w.classes.join(' ')}`).includes(word)));
  const groups = (weaponGroups(found, classes) as {name: string; list: Weapon[]}[]).map(g => ({...g, list: g.list.toSorted(byGain(gains))})), own = (g: {list: Weapon[]}) => Number(g.list.some(w => w.classes.some(c => classes.includes(c))));
  return groups.sort((a, b) => own(b) - own(a) || (gains ? shown(gains[b.list[0]!.id]) - shown(gains[a.list[0]!.id]) : 0));
}
export const shapeKinds = (catalog: Catalog) => [...new Set(catalog.weapons.map(w => w.group))];

export type MaterialTile = Material & {gain?: number; /** Whether every part that can be of it is. */ on: boolean};
/** What the weapon can be made of, best first. Without a weapon, what one could be made of. */
export function materialTiles(catalog: Catalog, whole: Part | null, gains: Gains | undefined, basic: boolean, chosen?: string): MaterialTile[] {
  return (whole ? materialsOf(catalog, whole) : catalog.materials).filter(m => !basic || BASIC.has(m.id))
    .map(m => ({...m, name: m.name.trim(), gain: gains?.[m.id], on: whole ? samePart(withMaterial(catalog, whole, m.id), whole) : m.id === chosen})).sort(byGain(gains));
}

export type PartOption = {id: string | null; name: string; does: string; gain?: number; on: boolean; whole: Part};
export const optionKey = ({path}: Pick<PlaceIn, 'path'>, id: string | null) => `${path.join('.')} ${id ?? ''}`;
/** What can be in a place of the weapon, best first and "None" last. */
export function partRow(catalog: Catalog, whole: Part, place: PlaceIn, gains: Gains | undefined): PartOption[] {
  const options = place.options.map((id): PartOption => {
    const next = place.part?.id === id ? whole : withPart(catalog, whole, place, id);
    return {id, name: partName(catalog, id), does: doesOf(catalog, next, id), gain: gains?.[optionKey(place, id)], on: next === whole, whole: next};
  });
  options.sort((a, b) => gains ? shown(b.gain) - shown(a.gain) || a.name.localeCompare(b.name) : 0);
  const none: PartOption[] = place.needed ? [] : [{id: null, name: 'None', does: 'Leaves this place empty', gain: gains?.[optionKey(place, null)], on: !place.part, whole: place.part ? withPart(catalog, whole, place, null) : whole}];
  return [...options, ...none];
}
export const baseKey = (id: string) => `base ${id}`;
/** What the base of a weapon is called, such as its handle. */
export const baseName = (id: string) => id.startsWith('bow_handle') ? 'Arrow rest' : id.startsWith('handle') ? 'Handle' : 'Base';
/** The other bases that a weapon can have, best first, with its own. */
export const baseRow = (catalog: Catalog, whole: Part, gains: Gains | undefined): PartOption[] => basesFor(catalog, whole).map((id): PartOption => {
  const next = whole.id === id ? whole : withBase(catalog, whole, id);
  return {id, name: partName(catalog, id), does: doesOf(catalog, next, id), gain: gains?.[baseKey(id)], on: next === whole, whole: next};
}).sort((a, b) => gains ? shown(b.gain) - shown(a.gain) || a.name.localeCompare(b.name) : 0);
/** Every other weapon that one new part would make, by `optionKey`. */
export const partWholes = (catalog: Catalog, whole: Part, places: PlaceIn[]): Record<string, Part> => Object.fromEntries(places.flatMap(place => partRow(catalog, whole, place, undefined).map(o => [optionKey(place, o.id), o.whole])));

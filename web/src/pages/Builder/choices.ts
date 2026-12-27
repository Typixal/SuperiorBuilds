// Everything that fits a place for gear, with what it would do to the damage.
import {doubtOf, itemNote, partsIcon, partsName, type Doubt} from '../../data/gear';
import {equip, equipParts, withMaterial} from '../../engine/logic.js';
import type {Build, Catalog, Gear, Item, Part, Place} from '../../engine/types';
import {ARMOR, gearIn, placeOf, type Slot} from './slots';

export type Gains = Record<string, number>;
export type Choice = {
  id: string; name: string; icon: number | null;
  /** The filter it falls under, and the kind as the pack names it. */
  group: string; kind: string; mod: string;
  note: string; item?: Item; parts?: Part;
  /** Undefined until it is worked out. */
  gain?: number;
  /** Why its damage is not to be trusted. */
  doubt?: Doubt;
  /** Whether it is in this place already. */
  worn: boolean;
  put: (gear: Gear) => void;
};

export const MADE = 'Made of parts';
export const GROUPS = [MADE, 'Sword', 'Axe', 'Spear', 'Dagger', 'Hammer', 'Staff', 'Bow', 'Crossbow', 'Scythe', 'Katana', 'Fist', 'Shield', 'Tool', 'Other'];
const inHand = (slot: Slot): slot is Slot & {on: 'weapon' | 'offhand'} => slot.on === 'weapon' || slot.on === 'offhand';
const groupOf = (slot: Slot, {kind, category}: Item) => !inHand(slot) ? kind : GROUPS.includes(kind) ? kind : category === 'Tool' || category === 'Shield' ? category : 'Other';

function fits(slot: Slot, {category, kind, slots}: Item): boolean {
  if (slot.on === 'armor') return kind === ARMOR[slot.n];
  if (slot.on === 'curio') return slots.includes(slot.kind!);
  return category === 'Weapon' || category === 'Tool' || (category === 'Shield' && slot.on === 'offhand');
}

/** What a new weapon made of parts is made of, unless the player says otherwise. */
export const materialOf = (build: Build) => build.weapon.parts?.slots[0]?.material ?? 'diamond';
/** What to rank for a place. Weapons made of parts are a list of their own. */
export const placesOf = (slot: Slot, material: string): Place[] => inHand(slot) ? [placeOf(slot), {kind: 'modular', on: slot.on, material}] : [placeOf(slot)];

const same = (a: Part | null, b: Part): boolean => a !== null && a.id === b.id && a.material === b.material
  && Object.keys({...a.slots, ...b.slots}).every(key => a.slots[key] && b.slots[key] && same(a.slots[key], b.slots[key]));

export function choicesFor(catalog: Catalog, build: Build, slot: Slot, material: string, [gains, made]: (Gains | undefined)[]): Choice[] {
  const now = gearIn(build, slot);
  const items = catalog.items.filter(i => fits(slot, i)).map((item): Choice => ({
    id: item.id, name: item.name, icon: item.icon, group: groupOf(slot, item), kind: item.kind === 'Other' ? 'Weapon' : item.kind, mod: item.mod, note: itemNote(item), item,
    gain: gains?.[item.id], doubt: inHand(slot) ? doubtOf(item) : undefined, worn: now.item === item.id, put: gear => equip(gear, item.id),
  }));
  if (!inHand(slot)) return items;
  return [...items, ...catalog.weapons.map((weapon): Choice => {
    const parts = withMaterial(catalog, weapon.part, material) as Part;
    return {
      id: weapon.id, name: partsName(catalog, parts), icon: partsIcon(catalog, parts), group: MADE, kind: weapon.name, mod: MADE, parts,
      note: weapon.classes.length ? `${MADE}. The weapon of ${weapon.classes.join(' and ')}` : `${MADE}, ${weapon.hands > 1 ? 'two hands' : 'one hand'}`,
      gain: made?.[weapon.id], worn: same(now.parts, parts), put: gear => equipParts(gear, structuredClone(parts)),
    };
  })];
}

const tough = ({item}: Choice) => item ? item.armor + item.toughness : 0, bonuses = ({item}: Choice) => item?.stats.length ?? 0;
/** The most damage first. Doubtful ones come after all others, and equal ones by their armor and bonuses. */
export const byGain = (a: Choice, b: Choice) => Number(!!a.doubt) - Number(!!b.doubt) || Math.round((b.gain ?? -Infinity) - (a.gain ?? -Infinity) || 0)
  || tough(b) - tough(a) || bonuses(b) - bonuses(a) || a.name.localeCompare(b.name);

/** What is worth trying in a place, best first: not what is there, and no curio that the build has on already. */
export function swapsFor(build: Build, slot: Slot, choices: Choice[]): Choice[] {
  const on = new Set(slot.on === 'curio' ? build.curios.map(c => c.gear.item) : []);
  return choices.filter(c => c.gain !== undefined && !c.worn && !on.has(c.id)).sort(byGain);
}

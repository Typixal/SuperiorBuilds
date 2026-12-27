// Everything that fits a place for gear, with what it would do to the damage. Spells and passives are choices too: see picks.ts.
import {doubtOf, itemNote, itemText, partsIcon, partsName, statsOf, type Doubt} from '../../data/gear';
import {passiveDetails, spellStats} from '../../data/picks';
import {equip, equipParts, withMaterial} from '../../engine/logic.js';
import type {Build, Catalog, Item, Part, PassiveNode, Place, Spell} from '../../engine/types';
import {ARMOR, gearIn, placeOf, type Slot} from './slots';

export type Gains = Record<string, number>;
export type Choice = {
  id: string; name: string; icon: number | null;
  /** The filter it falls under, and the kind as the pack names it. */
  group: string; kind: string; mod: string;
  note: string; cast?: string;
  /** What it is. One of these. */
  item?: Item; parts?: Part; spell?: Spell; node?: PassiveNode;
  /** Undefined until it is worked out. */
  gain?: number;
  /** Stands in place of the change in DPS, where the engine has none. */
  none?: 'Utility' | 'No numbers';
  /** Why its damage is not to be trusted. */
  doubt?: Doubt;
  /** Whether it is in this place already. */
  worn: boolean;
  /** Puts it into a build. */
  put: (build: Build) => void;
};

/** Every number of a choice as `[value, name]`, and its whole text. */
export function factsOf({item, spell, node, note}: Choice): {stats: [value: string, name: string][]; text: string} {
  if (item) return {stats: statsOf(item), text: itemText(item.text)};
  if (spell) return {stats: spellStats(spell), text: spell.text};
  return {stats: [], text: node ? passiveDetails(node) : `${note}.`};
}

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
/** What to rank for a place. Weapons made of parts are a list of their own. Curio places of one kind with the same in them share a ranking. */
export function placesOf(build: Build, slot: Slot, material: string): Place[] {
  if (inHand(slot)) return [placeOf(slot), {kind: 'modular', on: slot.on, material}];
  if (slot.on === 'armor') return [placeOf(slot)];
  const now = JSON.stringify(build.curios[slot.n]);
  return [{kind: 'curio', n: build.curios.findIndex(c => JSON.stringify(c) === now)}];
}

const same = (a: Part | null, b: Part): boolean => a !== null && a.id === b.id && a.material === b.material
  && Object.keys({...a.slots, ...b.slots}).every(key => a.slots[key] && b.slots[key] && same(a.slots[key], b.slots[key]));

export function choicesFor(catalog: Catalog, build: Build, slot: Slot, material: string, [gains, made]: (Gains | undefined)[]): Choice[] {
  const now = gearIn(build, slot);
  const items = catalog.items.filter(i => fits(slot, i)).map((item): Choice => ({
    id: item.id, name: item.name, icon: item.icon, group: groupOf(slot, item), kind: item.kind === 'Other' ? 'Weapon' : item.kind, mod: item.mod, note: itemNote(item), item,
    gain: gains?.[item.id], doubt: inHand(slot) ? doubtOf(item) : undefined, worn: now.item === item.id, put: b => equip(gearIn(b, slot), item.id),
  }));
  if (!inHand(slot)) return items;
  return [...items, ...catalog.weapons.map((weapon): Choice => {
    const parts = withMaterial(catalog, weapon.part, material) as Part;
    return {
      id: weapon.id, name: partsName(catalog, parts), icon: partsIcon(catalog, parts), group: MADE, kind: weapon.name, mod: MADE, parts,
      note: weapon.classes.length ? `${MADE}. The weapon of ${weapon.classes.join(' and ')}` : `${MADE}, ${weapon.hands > 1 ? 'two hands' : 'one hand'}`,
      gain: made?.[weapon.id], worn: same(now.parts, parts), put: b => equipParts(gearIn(b, slot), structuredClone(parts)),
    };
  })];
}

const tough = ({item}: Choice) => item ? item.armor + item.toughness : 0, bonuses = ({item}: Choice) => item?.stats.length ?? 0;
const shown = ({gain}: Choice) => gain === undefined ? -Infinity : Math.round(gain);
/** Whether it shows as +1 or more. */
export const adds = (gain?: number) => gain !== undefined && Math.round(gain) >= 1;
/** The most damage first. Doubtful ones come after all others, and equal ones by their armor and bonuses. It compares the numbers as
 *  the player sees them: to round the difference would let +1 stand before +2. */
export const byGain = (a: Choice, b: Choice) => Number(!!a.doubt) - Number(!!b.doubt) || shown(b) - shown(a)
  || tough(b) - tough(a) || bonuses(b) - bonuses(a) || a.name.localeCompare(b.name);

/** What else could be in a place, best first. */
export const swapsFor = (choices: Choice[]): Choice[] => choices.filter(c => c.gain !== undefined && !c.worn).sort(byGain);

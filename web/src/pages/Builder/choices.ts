// Everything that fits a place for gear, with what it would do to the damage. Spells and passives are choices too: see picks.ts.
import {doubtOf, itemNote, itemText, statsOf, type Doubt} from '../../data/gear';
import {partsIcon, partsName, samePart, shapesOf} from '../../data/parts';
import {passiveDetails, spellStats} from '../../data/picks';
import {equip, equipParts} from '../../engine/logic.js';
import type {Build, Catalog, Item, Part, PassiveNode, Place, Spell, Weapon} from '../../engine/types';
import type {Ranking} from '../../state/useGains';
import {ARMOR, gearIn, inHand, placeOf, type Slot} from './slots';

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
  none?: 'Utility' | 'No numbers' | 'Not ranked' | 'Not counted';
  /** Why its damage is not to be trusted. */
  doubt?: Doubt;
  /** Whether it is in this place already. */
  worn: boolean;
  /** Puts it into a build. */
  put: (build: Build) => void;
};

/** Why there is no change in DPS. For those that are not ranked, the doubt says it. */
export const WITHOUT: Partial<Record<NonNullable<Choice['none']>, string>> = {
  Utility: 'This spell deals no damage itself.',
  'No numbers': 'The damage of this spell could not be read from the pack, so it is not counted.',
  'Not counted': 'Not in the DPS number. This skill helps in ways a training dummy can not show.',
};

/** Every number of a choice as `[value, name]`, and its whole text. */
export function factsOf({item, spell, node, note}: Choice): {stats: [value: string, name: string][]; text: string} {
  if (item) return {stats: statsOf(item), text: itemText(item.text)};
  if (spell) return {stats: spellStats(spell), text: spell.text};
  return {stats: [], text: node ? passiveDetails(node) : `${note}.`};
}

export const GROUPS = ['Sword', 'Axe', 'Spear', 'Dagger', 'Hammer', 'Staff', 'Bow', 'Crossbow', 'Scythe', 'Katana', 'Fist', 'Shield', 'Tool', 'Other'];
const groupOf = (slot: Slot, {kind, category}: Item) => !inHand(slot) ? kind : GROUPS.includes(kind) ? kind : category === 'Tool' || category === 'Shield' ? category : 'Other';

function fits(slot: Slot, {category, kind, slots}: Item): boolean {
  if (slot.on === 'armor') return kind === ARMOR[slot.n];
  if (slot.on === 'curio') return slots.includes(slot.kind!);
  return category === 'Weapon' || category === 'Tool' || (category === 'Shield' && slot.on === 'offhand');
}

/** What to rank for a place. Curio places of one kind with the same in them share a ranking. */
export function placesOf(build: Build, slot: Slot): Place[] {
  if (slot.on !== 'curio') return [placeOf(slot)];
  const now = JSON.stringify(build.curios[slot.n]);
  return [{kind: 'curio', n: build.curios.findIndex(c => JSON.stringify(c) === now)}];
}
/** Everything finished that fits a place. */
export function choicesFor(catalog: Catalog, build: Build, slot: Slot, gains?: Gains): Choice[] {
  const now = gearIn(build, slot);
  return catalog.items.filter(i => fits(slot, i)).map((item): Choice => ({
    id: item.id, name: item.name, icon: item.icon, group: groupOf(slot, item), kind: item.kind === 'Other' ? 'Weapon' : item.kind, mod: item.mod, note: itemNote(item), item,
    gain: gains?.[item.id], doubt: inHand(slot) ? doubtOf(item) : undefined, worn: now.item === item.id, put: b => equip(gearIn(b, slot), item.id),
  }));
}

/** What a new modular weapon is made of, unless the player says otherwise. */
export const DEFAULT_MATERIAL = 'diamond';
/** Ranks a hand with other weapons in it. `id` says what they are. */
export const partsRanking = (id: string, on: 'weapon' | 'offhand', wholes: (now: Part | null) => Record<string, Part>): Ranking => ({
  id: `${on} ${id}`, builds: build => Object.fromEntries(Object.entries(wholes(build[on].parts)).map(([name, parts]) => [name, {...build, [on]: {...build[on], item: '', parts}}])),
});
/** Ranks every shape for a hand, with the material and the parts that the weapon has now. */
export const shapeRanking = (catalog: Catalog, on: 'weapon' | 'offhand', material = DEFAULT_MATERIAL) => partsRanking(`shapes ${material}`, on, now => shapesOf(catalog, now, material));
/** Every modular weapon that fits a place, with the material and the parts that the one there has. */
export function shapeChoices(catalog: Catalog, build: Build, slot: Slot, gains?: Gains, material = DEFAULT_MATERIAL): Choice[] {
  if (!inHand(slot)) return [];
  const now = gearIn(build, slot).parts, wholes = shapesOf(catalog, now, material);
  return catalog.weapons.map((weapon): Choice => {
    const parts = wholes[weapon.id]!;
    return {
      id: weapon.id, name: partsName(catalog, parts), icon: partsIcon(catalog, parts), group: weapon.group, kind: weapon.name, mod: 'Modular', parts, note: shapeNote(weapon),
      gain: gains?.[weapon.id], worn: samePart(now, parts), put: b => equipParts(gearIn(b, slot), structuredClone(parts)),
    };
  });
}
/** Such as "One hand. Bloodripper". */
export const shapeNote = ({hands, classes}: Weapon) => [hands > 1 ? 'Two hands' : 'One hand', classes.join(' and ')].filter(Boolean).join('. ');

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

// The places for gear, as the player names them and as the address does.
import {gearAt} from '../../engine/logic.js';
import type {Build, Gear, Place} from '../../engine/types';

/** `key` is how the address names it, such as `helmet` or `ring-2`. */
export type Slot = {key: string; label: string; on: 'weapon' | 'offhand' | 'armor' | 'curio'; n: number; /** The kind of a curio. */ kind?: string};

export const ARMOR = ['Helmet', 'Chestplate', 'Leggings', 'Boots'];
/** "familiar_trinket" as "Familiar trinket". */
export const plain = (id: string) => id.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());

export const slotsOf = (build: Build): Slot[] => [
  {key: 'weapon', label: 'Weapon', on: 'weapon', n: 0},
  {key: 'offhand', label: 'Offhand', on: 'offhand', n: 0},
  ...ARMOR.map((label, n): Slot => ({key: label.toLowerCase(), label, on: 'armor', n})),
  ...build.curios.map(({slot}, n): Slot => {
    const all = build.curios.flatMap((c, i) => c.slot === slot ? [i] : []), nth = all.indexOf(n) + 1;
    return {key: all.length > 1 ? `${slot}-${nth}` : slot, label: all.length > 1 ? `${plain(slot)} ${nth}` : plain(slot), on: 'curio', n, kind: slot};
  }),
];
const ORDER = ['necklace', 'ring', 'hands', 'back', 'belt', 'charm', 'feet'];
/** Curio places as they lie beside the item: jewelry first, and what the player seldom looks for last. */
export const inOrder = (curios: Slot[]) => {
  const at = ({kind}: Slot) => (ORDER.indexOf(kind!) + 1) || ORDER.length + 1;
  return [...curios].sort((a, b) => at(a) - at(b));
};
/** The place an address names. Without one, or if the build has it no longer, the weapon. */
export function slotAt(build: Build, key: string | null): Slot {
  const slots = slotsOf(build);
  return slots.find(s => s.key === key) ?? slots.find(s => s.key === key?.replace(/-1$/, '') || s.key === `${key}-1`) ?? slots[0]!;
}
export const gearIn = (build: Build, slot: Slot): Gear => gearAt(build, slot);
export const placeOf = ({on, n}: Slot): Place => ({kind: on, n});

/** What the item browser is called for a place. */
export function browseTitle({on, label, kind}: Slot): {name: string; text: string} {
  const name = on === 'weapon' ? 'Weapons' : on === 'offhand' ? 'Offhand' : on === 'curio' ? plain(kind!) : label === 'Helmet' || label === 'Chestplate' ? `${label}s` : label;
  return {name, text: `Every ${on === 'weapon' ? 'weapon' : 'item for this slot'} in the pack, ranked for this build.`};
}

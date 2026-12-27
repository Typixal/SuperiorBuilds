// What the gear step shows of the places and the swaps, without any drawing.
import {itemText} from '../../data/gear';
import {fold} from '../../engine/logic.js';
import type {Build} from '../../engine/types';
import {adds, type Choice} from './choices';
import {gearIn, inOrder, slotsOf, type Slot} from './slots';

export const isFilled = (build: Build, slot: Slot) => { const {item, parts} = gearIn(build, slot); return !!item || parts !== null; };

/** The curio places: with something in them, empty ones where something would add damage, and the others. `best` is the best gain of a
 *  place, or undefined if it is not known yet. */
export function curioGroups(build: Build, best: (slot: Slot) => number | undefined) {
  const slots = inOrder(slotsOf(build).filter(s => s.on === 'curio')), empty = slots.filter(s => !isFilled(build, s));
  const able = empty.filter(s => { const gain = best(s); return gain === undefined || adds(gain); });
  return {worn: slots.filter(s => isFilled(build, s)), able, idle: empty.filter(s => !able.includes(s))};
}

const plain = (text: string) => fold(text).replace(/\s+/g, ' ').trim();
const texts = new WeakMap<object, string>();
/** The name, the stats and the text, each in a line of its own. */
function textOf(choice: Choice): string {
  const known = texts.get(choice);
  if (known !== undefined) return known;
  const {name, note, item} = choice, text = [name, ...(item ? [...item.stats.map(s => s.text), itemText(item.text)] : [note])].map(plain).join('\n');
  texts.set(choice, text);
  return text;
}
/** The swaps with these words in them, in the same order. `gaining` leaves only those that surely add damage. */
export function findIn(list: Choice[], text: string, gaining: boolean): Choice[] {
  const words = plain(text);
  return list.filter(c => (!gaining || (adds(c.gain) && !c.doubt)) && (!words || textOf(c).includes(words)));
}

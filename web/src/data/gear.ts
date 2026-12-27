// What the pages say about a piece of gear.
import {isMainPart, partRows} from '../engine/logic.js';
import type {Catalog, Gear, Item, Part} from '../engine/types';
import {firstSentence} from './names';

const items = new WeakMap<Catalog, Map<string, Item>>();
export function itemOf(catalog: Catalog, id: string): Item | undefined {
  let known = items.get(catalog);
  if (!known) items.set(catalog, known = new Map(catalog.items.map(i => [i.id, i])));
  return known.get(id);
}

/** Why an item comes after the others in a ranking. `short` is for a list, and `mark` stands under a tile in place of the number. */
export type Doubt = {short: string; mark: string; title: string; text: string};
const TOO_FAST: Doubt = {short: 'Probably too high', mark: 'Unsure', title: 'DPS is probably too high.', text: 'The pack data has no attack speed for this weapon, so the engine assumes a very fast one.'};
const CREATIVE: Doubt = {short: 'Creative Mode only', mark: 'Creative', title: 'Creative Mode only.', text: 'Its own text in the pack says so.'};
export const doubtOf = (item: Item): Doubt | undefined => item.damage !== null && item.speed === null ? TOO_FAST : /^creative mode only/i.test(item.text) ? CREATIVE : undefined;

/** Puts "Title Weapon hits do this" as "Title: Weapon hits do this". */
function named(text: string): string {
  const words = text.split(' '), at = words.findIndex((word, n) => n > 0 && /^\p{Lu}/u.test(word) && /^[\p{Ll}…]/u.test(words[n + 1] ?? ''));
  return at < 0 ? text : `${words.slice(0, at).join(' ')}: ${words.slice(at).join(' ')}`;
}
/** The text of an item without the signs that only the game can draw. */
export function itemText(text: string): string {
  const [first = '', ...rest] = text.replace(/(Greater )?For in-game docs, install:.*$/s, '').replace(/⌛ \d+s/g, '').split(/ꭀ/);
  const title = 'Unique Effect: ', start = first.trim().startsWith(title) ? first.trim().slice(title.length) : first;
  const titled = start === first ? first : named(start), head = titled === start && start !== first && !/[.!?]/.test(start) ? `${start.trim()}:` : titled;
  return [head, ...rest].join(' ').replace(/On Right Click:/g, 'Right click:').replace(/Hold Right Click:/g, 'Hold right click:')
    .replace(/[\u{ab30}-\u{ab6f}\u{2300}-\u{23ff}\u{25a0}-\u{27bf}\u{1f000}-\u{1faff}ℹ]\u{fe0f}?/gu, '').replace(/[ \t]+/g, ' ').trim();
}
/** Every number of an item as `[value, name]`: its own, then its bonuses. */
export function statsOf(item: Item): [value: string, name: string][] {
  const own = [[item.damage, 'damage'], [item.speed, 'attack speed'], [item.armor || null, 'armor'], [item.toughness || null, 'toughness'], [item.knockback ? `${item.knockback}%` : null, 'knockback resistance']] as const;
  return [...own.flatMap(([value, name]): [string, string][] => value === null ? [] : [[String(value), name]]),
    ...item.stats.map(({text}): [string, string] => { const [, value = '', name] = text.match(/^([+-]?[\d.,]+%?) (.*)$/s) ?? [, '', text]; return [value, name!]; })];
}
/** One line about an item: its bonuses, or what it does. */
export function itemNote(item: Item): string {
  if (item.stats.length) return item.stats.slice(0, 2).map(s => s.text).join(', ');
  if (item.armor || item.toughness) return [item.armor && `${item.armor} armor`, item.toughness && `${item.toughness} toughness`].filter(Boolean).join(', ');
  const text = itemText(item.text).split('\n')[0]!;
  if (!text && item.damage !== null) return `${item.damage} damage${item.speed === null ? '' : `, ${item.speed} speed`}`;
  // The title of an effect says little on its own.
  return firstSentence(text.replace(/^[^.!?:]{3,40}: (?=\p{Lu})/u, ''));
}

const mainPart = (catalog: Catalog, whole: Part): Part => partRows(catalog, whole).map(r => r.part as Part | undefined).find(p => p && isMainPart(p.id)) ?? whole;
const idsOf = (part: Part): string => [part.id, ...Object.keys(part.slots).sort().map(key => idsOf(part.slots[key]!))].join();
/** Such as "Diamond War Sickle", for a weapon made of parts. */
export function partsName(catalog: Catalog, whole: Part): string {
  const part = mainPart(catalog, whole), material = catalog.materials.find(m => m.id === part.material)?.name.trim() ?? '', ids = idsOf(whole);
  // A changed weapon keeps the name of the kind that has the same main part.
  const kind = catalog.weapons.find(w => idsOf(w.part) === ids) ?? catalog.weapons.find(w => mainPart(catalog, w.part).id === part.id);
  return `${material} ${kind?.name ?? catalog.parts[part.id]?.name ?? part.id}`.trim();
}
export const partsIcon = (catalog: Catalog, whole: Part) => catalog.materials.find(m => m.id === mainPart(catalog, whole).material)?.icon ?? null;

export type Worn = {name: string; icon: number | null; item?: Item};
/** What lies in a place of the build, or null for an empty one. */
export function wornIn(catalog: Catalog, gear: Gear): Worn | null {
  if (gear.parts) return {name: partsName(catalog, gear.parts), icon: partsIcon(catalog, gear.parts)};
  if (!gear.item) return null;
  const item = itemOf(catalog, gear.item);
  return {name: item?.name ?? gear.item, icon: item?.icon ?? null, item};
}

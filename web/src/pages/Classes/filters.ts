// The filters of the list of classes. The address holds them.
import type {ClassCard, ClassNumbers} from '../../data/load';
import {fold} from '../../engine/logic.js';
import {STYLES} from '../Builds/filters';

export const RATINGS = ['Damage', 'Toughness', 'Healing', 'Mobility', 'Control'];
export const SORTS: Record<string, string> = {pack: 'Class order', ...Object.fromEntries(RATINGS.map(name => [name.toLowerCase(), name])), name: 'Name'};

export type Filters = {q: string; /** Empty for any. */ style: string; view: 'cards' | 'compare'; sort: string};
/** What a view is sorted by at first. */
export const firstSort = (view: string) => view === 'compare' ? 'damage' : 'pack';

/** What an address asks for. Values that do not exist count as none. */
export function readFilters(params: URLSearchParams): Filters {
  const view = params.get('view') === 'compare' ? 'compare' : 'cards', sort = params.get('sort') ?? '';
  return {q: params.get('q') ?? '', style: STYLES.find(name => name === params.get('style')) ?? '', view, sort: Object.hasOwn(SORTS, sort) ? sort : firstSort(view)};
}

export const scoreOf = (numbers: ClassNumbers, id: string, rating: string) => numbers.classes[id]?.ratings.find(r => r.name === rating)?.score ?? 0;

/** The classes that fit, and how many of each playstyle fit the search. */
export function sift(classes: ClassCard[], numbers: ClassNumbers, {q, style, sort}: Filters): {list: ClassCard[]; counts: Record<string, number>} {
  const words: string[] = fold(q.trim()).split(/\s+/).filter(Boolean), dps = (c: ClassCard) => numbers.classes[c.id]?.dps ?? 0;
  const found = classes.filter(c => { const text = fold([c.name, c.role, c.weapon, c.pitch].join(' ')); return words.every(word => text.includes(word)); });
  const list = found.filter(c => !style || c.tags.includes(style)), rating = SORTS[sort]!;
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
  // The score for damage goes up to 5 only, so the DPS says more.
  else if (sort !== 'pack') list.sort((a, b) => (sort === 'damage' ? 0 : scoreOf(numbers, b.id, rating) - scoreOf(numbers, a.id, rating)) || dps(b) - dps(a));
  return {list, counts: {all: found.length, ...Object.fromEntries(STYLES.map(name => [name, found.filter(c => c.tags.includes(name)).length]))}};
}

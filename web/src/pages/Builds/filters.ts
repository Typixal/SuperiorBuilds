// The filters of the list of ready builds. The address holds them.
import type {BuildKind, ClassCard, ReadyBuild} from '../../data/load';
import {fold} from '../../engine/logic.js';

export const KINDS: Record<BuildKind, [many: string, one: string]> = {
  class: ['Class builds', 'Class build'], pair: ['Class pairs', 'Class pair'], mechanic: ['Shared mechanics', 'Shared mechanic'], guide: ['Guide builds', 'Guide build'],
};
export const STYLES = ['Melee', 'Ranged', 'Magic', 'Mobile', 'Companion', 'Support', 'Stealth', 'Control', 'Affliction', 'Summoner', 'Tank', 'Utility'];
/** By class points. A build without any names no classes yet, so it is neither cheap nor expensive. */
export const COSTS: Record<string, {name: string; fits: (points: number) => boolean}> = {
  low: {name: 'Under 200 points', fits: n => n > 0 && n < 200}, middle: {name: '200 to 350 points', fits: n => n >= 200 && n <= 350}, high: {name: 'Over 350 points', fits: n => n > 350},
};
type Order = (a: ReadyBuild, b: ReadyBuild) => number;
export const SORTS: Record<string, {name: string; by: Order}> = {
  damage: {name: 'Most damage', by: (a, b) => b.dps - a.dps},
  points: {name: 'Fewest points', by: (a, b) => (a.cost.points || Infinity) - (b.cost.points || Infinity) || 0},
  name: {name: 'Name', by: (a, b) => a.name.localeCompare(b.name)},
};

/** Each is empty for "any". */
export type Filters = {q: string; class: string; style: string; cost: string; kind: BuildKind | ''; sort: string};

/** What an address asks for. Values that do not exist count as none. */
export function readFilters(params: URLSearchParams, classes: ClassCard[]): Filters {
  const one = (name: string, known: string[]) => known.find(value => value === params.get(name)) ?? '';
  return {
    q: params.get('q') ?? '', class: one('class', classes.map(c => c.id)), style: one('style', STYLES), cost: one('cost', Object.keys(COSTS)),
    kind: one('kind', Object.keys(KINDS)) as BuildKind | '', sort: one('sort', Object.keys(SORTS)),
  };
}

/** The builds that fit, and how many of each kind fit apart from the kind that is asked for. */
export function sift(builds: ReadyBuild[], classes: ClassCard[], f: Filters): {list: ReadyBuild[]; counts: Record<BuildKind | 'all', number>} {
  const words: string[] = fold(f.q.trim()).split(/\s+/).filter(Boolean), card = (id?: string) => classes.find(c => c.id === id);
  const fits = builds.filter(b => {
    if (f.class && !b.classes.includes(f.class) || f.style && !card(b.classes[0])?.tags.includes(f.style) || f.cost && !COSTS[f.cost]!.fits(b.cost.points)) return false;
    if (!words.length) return true;
    const text = fold([b.name, KINDS[b.kind][1], ...b.classes.map(id => card(id)?.name), ...b.why, ...b.strengths, ...b.weaknesses].join(' '));
    return words.every(word => text.includes(word));
  });
  const of = (kind: BuildKind) => fits.filter(b => b.kind === kind), list = f.kind ? of(f.kind) : [...fits];
  if (f.sort) list.sort(SORTS[f.sort]!.by);
  return {list, counts: {all: fits.length, class: of('class').length, pair: of('pair').length, mechanic: of('mechanic').length, guide: of('guide').length}};
}

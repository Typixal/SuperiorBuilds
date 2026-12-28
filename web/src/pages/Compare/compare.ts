// Two builds next to each other, as rows of text.
import {wornIn} from '../../data/gear';
import {isHidden} from '../../data/hidden';
import {statDiff} from '../../engine/logic.js';
import type {Build, Catalog, Evaluation, Gear} from '../../engine/types';
import {num} from '../../ui/number';
import {UNKNOWN} from '../Builder/shared';
import {ARMOR, byKind, plain} from '../Builder/slots';

export type Side = {build: Build; result: Evaluation};
/** `better` is missing where both are equal, and where more is neither good nor bad. */
export type CompareRow = {name: string; a: string; b: string; better?: 'a' | 'b'};
export type CompareGroup = {title: string; rows: CompareRow[]};

const NONE = 'None';
/** Two numbers of which the higher is better. A difference that cannot be seen is none. */
function higher(name: string, a: number, b: number, write: (value: number) => string): CompareRow {
  const row = {name, a: write(a), b: write(b)};
  return row.a === row.b ? row : {...row, better: a > b ? 'a' : 'b'};
}

export function compareRows(catalog: Catalog, a: Side, b: Side): CompareGroup[] {
  const both = (name: string, of: (side: Side) => string): CompareRow => ({name, a: of(a), b: of(b)});
  const damage = (name: string, key: 'dps' | 'burst' | 'total') => higher(name, a.result.report[key], b.result.report[key], num);
  const score = ({result}: Side, name: string) => result.analysis.ratings.find(r => r.name === name)?.score ?? 0;
  const worn = (gear: Gear) => wornIn(catalog, gear)?.name;
  // Which of two ring slots a ring lies in makes no difference.
  const curios = (kind: string) => ({build}: Side) => build.curios.flatMap(({slot, gear}) => slot === kind ? worn(gear) ?? [] : []).sort().join(', ') || NONE;
  const kinds = [...new Set([...a.build.curios, ...b.build.curios].map(c => c.slot))].sort(byKind);
  const list = (key: 'strengths' | 'weaknesses') => ({result}: Side) => result.analysis[key].join('\n') || 'Nothing stands out';
  const groups: CompareGroup[] = [
    {title: 'Damage', rows: [
      damage('DPS', 'dps'), damage('DPS in the first 10 seconds', 'burst'), ...(a.build.target.count > 1 ? [damage('DPS on the whole group', 'total')] : []),
    ]},
    {title: 'Ratings', rows: a.result.analysis.ratings.map(({name}) => higher(name, score(a, name), score(b, name), String))},
    {title: 'What it takes', rows: [
      both('Classes', ({build}) => build.classes.map(({id}) => isHidden(id) ? UNKNOWN : catalog.classes.find(c => c.id === id)?.name ?? UNKNOWN).join(', ') || NONE),
      both('Class points', ({result}) => num(result.cost.total)), both('Power', ({result}) => num(result.cost.power)), both('Passive points', ({result}) => num(result.cost.passives)),
    ]},
    {title: 'Gear', rows: [
      both('Weapon', ({build}) => worn(build.weapon) ?? NONE), both('Offhand', ({build}) => worn(build.offhand) ?? NONE),
      ...ARMOR.map((name, n) => both(name, ({build}) => worn(build.armor[n]!) ?? NONE)), ...kinds.map(kind => both(plain(kind), curios(kind))),
    ].filter(row => row.a !== row.b)},
    {title: 'Good at and watch out for', rows: [both('Good at', list('strengths')), both('Watch out for', list('weaknesses'))]},
    {title: 'Stats that differ', rows: (statDiff(a.result.report, b.result.report) as {name: string; a: string; b: string; better: 'a' | 'b' | ''}[]).map(({better, ...row}) => better ? {...row, better} : row)},
  ];
  return groups.filter(group => group.rows.length);
}

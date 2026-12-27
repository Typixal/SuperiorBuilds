// The numbers of the results as rows. With a trial, `was` is the number without it, and only there if it differs.
import type {Evaluation, Rating} from '../../engine/types';
import {num, percent} from '../../ui/number';
import {lifeOf} from './shared';

/** `better` is missing where more is neither good nor bad. */
export type Row = {name: string; now: string; was?: string; better?: boolean};

/** All parts of the results in order. Those with `shut` are long and start closed. */
export const SECTIONS = [
  {id: 'parts', name: 'Damage from'}, {id: 'fix', name: 'Fix these'}, {id: 'next', name: 'What to improve next'}, {id: 'weapon', name: 'Weapon'},
  {id: 'alive', name: 'Staying alive'}, {id: 'active', name: 'Count as active'}, {id: 'stacks', name: 'Stacks'},
  {id: 'rates', name: 'How often things happen', shut: true}, {id: 'averages', name: 'Average stacks', shut: true},
  {id: 'ratings', name: 'Ratings'}, {id: 'good', name: 'Good at and watch out for'}, {id: 'feed', name: 'Skills that feed each other', shut: true},
  {id: 'stats', name: 'All stats', shut: true}, {id: 'cost', name: 'Cost'}, {id: 'count', name: 'How to count', shut: true}, {id: 'uncounted', name: 'What is not counted', shut: true},
] as const satisfies {id: string; name: string; shut?: boolean}[];
export type SectionId = typeof SECTIONS[number]['id'];

const row = (name: string, now: string, was?: string, better?: boolean): Row => was === undefined || was === now ? {name, now} : {name, now, was, better};
/** With as many decimals as given at most. */
const round = (value: number, digits: number) => value.toLocaleString('en-US', {maximumFractionDigits: digits});
const damage = (dps: number) => dps < 10 ? round(dps, 1) : num(dps);

/** The reason of a rating. The engine leaves out the unit. */
export const whyOf = ({why}: Rating) => why.replace(' per second against ', ' DPS against ');
export const halves = (score: number) => Math.round(score * 2) / 2;
export const shareOf = (share: number) => share < 0.01 ? 'Under 1%' : percent(share);

/** What deals the damage, most first. What rounds to nothing is left out. */
export const damageOf = ({report}: Evaluation, was?: Evaluation | null) => report.parts.filter(p => p.dps >= 0.05).sort((a, b) => b.dps - a.dps).map(p => {
  const before = was && (was.report.parts.find(q => q.name === p.name)?.dps ?? 0);
  return {...row(p.name, damage(p.dps), before == null ? undefined : damage(before), p.dps > (before ?? 0)), share: p.share, detail: p.detail};
});

export function weaponRows({report: {weapon: now}}: Evaluation, was?: Evaluation | null): Row[] {
  const before = was?.report.weapon, rows: [string, (w: typeof now) => number, (value: number) => string][] = [
    ['Damage per hit', w => w.hit, damage], ['Hits per second', w => w.rate, v => round(v, 2)], ['Critical chance', w => w.crit_chance, v => `${round(v * 100, 1)}%`], ['Critical damage', w => w.crit_damage, v => `${round(v * 100, 1)}%`],
  ];
  return rows.map(([name, of, write]) => row(name, write(of(now)), before && write(of(before)), before && of(now) > of(before)));
}

/** What a weapon does, for the box about it and the large picture. The engine tells the damage per hit only for the main hand. */
export function handRows(on: 'weapon' | 'offhand', now?: Evaluation | null, was?: Evaluation | null): Row[] {
  if (!now) return [];
  const dps = row('DPS', damage(now.report.dps), was ? damage(was.report.dps) : undefined, now.report.dps > (was?.report.dps ?? 0)), life = lifeRows(now, was).slice(0, 3);
  if (on === 'offhand') return [dps, ...life];
  const hit = (r: Evaluation) => round(r.report.weapon.hit, 1), rate = (r: Evaluation) => round(r.report.weapon.rate, 2), before = was?.report.weapon;
  return [dps, row('Damage per hit', hit(now), was ? hit(was) : undefined, now.report.weapon.hit > (before?.hit ?? 0)), row('Hits per second', rate(now), was ? rate(was) : undefined, now.report.weapon.rate > (before?.rate ?? 0)), ...life.filter(r => r.name === 'Armor')];
}

const healing = (result?: Evaluation | null) => result?.analysis.ratings.find(r => r.name === 'Healing');
export function lifeRows(now: Evaluation, was?: Evaluation | null): Row[] {
  const before = lifeOf(was), heal = healing(now), healed = healing(was), size = (text?: string) => parseFloat(text?.replaceAll(',', '') ?? '');
  return [...lifeOf(now).map(([value, name], n) => row(name!.replace(/^./, c => c.toUpperCase()), value!, before[n]?.[0], size(value) > size(before[n]?.[0]))),
    ...(heal ? [row('Healing', heal.why, healed?.why, healed && heal.score !== healed.score ? heal.score > healed.score : undefined)] : [])];
}

export function statRows({report: {stats}}: Evaluation, was?: Evaluation | null) {
  const before = new Map(was?.report.stats.map(s => [s.name, s])), rows = stats.map(s => {
    const old = before.get(s.name);
    before.delete(s.name);
    return {...row(s.name, s.text, was ? old?.text ?? 'none' : undefined, s.value > (old?.value ?? 0)), sources: s.sources};
  });
  return [...rows, ...[...before.values()].map(s => ({...row(s.name, 'none', s.text, s.value < 0), sources: []}))];
}

export const costRows = ({cost}: Evaluation, was?: Evaluation | null): Row[] => ([['Class points', 'total'], ['For skills', 'skills'], ['For classes', 'classes'], ['Power', 'power'], ['Passive points', 'passives']] as const)
  .map(([name, key]) => row(name, num(cost[key]), was ? num(was.cost[key]) : undefined));

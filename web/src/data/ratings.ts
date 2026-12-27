// How the site words the ratings of a class and the values of its skills.
import type {SkillNumbers} from './load';

type Rating = {name: string; score: number};

export const wordOf = (score: number) => score >= 4.5 ? 'Excellent' : score >= 3.5 ? 'Strong' : score >= 2.5 ? 'Fair' : score >= 0.5 ? 'Weak' : 'None found';
/** "a, b and c". */
export const andList = (list: string[]) => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
export const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

/** What a class is best at and what it has little or none of, at most three each. The range is neither good nor bad. The pack
 *  calls a class mobile for a little speed too, and "little or no mobility" next to that tag would only confuse. */
export function standing(ratings: Rating[], tags: string[]): {best: string[]; lacks: string[]} {
  const all = ratings.filter(r => r.name !== 'Range'), names = (list: Rating[]) => list.slice(0, 3).map(r => r.name.toLowerCase());
  return {
    best: names(all.filter(r => r.score >= 3.5).sort((a, b) => b.score - a.score)),
    lacks: names(all.filter(r => r.score <= 1 && !(r.name === 'Mobility' && tags.includes('Mobile'))).sort((a, b) => a.score - b.score)),
  };
}

/** From the tags, because the engine rates one build and not all that the class can hold. */
export const rangeOf = (tags: string[]) => !tags.includes('Ranged') ? 'Melee' : tags.includes('Melee') ? 'Melee and ranged' : 'Ranged';
export const fightsWith = (weapon: string) => `Fights with ${weapon.includes(' or ') ? 'a ' : /^[AEIOU]/.test(weapon) ? 'an ' : weapon.endsWith('s') ? '' : 'a '}${weapon}`;

/** From rank 1 to rank 5, or all that the ranks add where each adds something else. `from` is empty where rank 1 is not known. Null if nothing changes. */
export function growth(ranks: string[]): {from: string; to: string} | {list: string} | null {
  const known = ranks.filter(Boolean), first = ranks[0]!, last = ranks.at(-1)!;
  if (known.some(value => value.includes(',')) || !first && new Set(known).size === known.length && !/\d/.test(known.join(''))) return {list: known.join(', ')};
  return first === last ? null : {from: first, to: last};
}

/** What a skill costs at low ranks, where it adds nothing at rank 5. */
export function lossOf(gains: number[] | null): {worst: number; ranks: string} | null {
  if (!gains || Math.abs(gains[4]!) >= 0.5) return null;
  const bad = gains.flatMap((gain, n) => gain <= -0.5 ? n + 1 : []);
  return bad.length ? {worst: Math.min(...gains), ranks: bad.length > 1 ? `at ranks ${bad[0]} to ${bad.at(-1)}` : `at rank ${bad[0]}`} : null;
}

/** The first three values of a skill that grow, each in one line. */
export const steps = (skill: SkillNumbers): string[] => skill.values.flatMap(({label, ranks}) => {
  const grown = growth(ranks);
  return !grown || 'list' in grown ? [] : `${label} ${grown.from ? `${grown.from}\u00a0→\u00a0${grown.to}` : `up to ${grown.to}`}`;
}).slice(0, 3);

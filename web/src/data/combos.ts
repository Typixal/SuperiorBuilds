// How two classes feed each other: what one puts on enemies or does, and what the other gets for it.
import type {ClassCard, ClassTexts} from './load';

type Texts = Pick<ClassTexts['classes'][string], 'creates' | 'uses' | 'pairs'>;
export type Link = {effect: string; /** Skills that create it. */ made: string[]; /** Skills that pay it off. */ used: string[]};

/** Effects that count for a skill that wants "Any debuff". */
const DEBUFFS = ['Venom', 'Bleeding', 'Ailments', 'Curses', 'Slow', 'Shock', 'Smoldering', 'Rend', 'Wet'];

export function linksBetween(from: Texts, to: Texts): Link[] {
  const makes = (effect: string) => from.creates.find(([name]) => name === effect)?.[1] ?? [];
  return to.uses.flatMap(([effect, used]) => {
    const made = [...new Set(effect === 'Any debuff' ? DEBUFFS.flatMap(makes) : makes(effect))];
    return made.length ? [{effect, made, used}] : [];
  });
}

export type Partner = {id: string; score: number; lock: string};
/** All other classes, those that share the most first. `score` counts shared effects and whether one recommends the other. */
export function partnersOf(id: string, all: ClassTexts['classes'], cards: ClassCard[]): Partner[] {
  const own = all[id]!;
  return cards.filter(c => c.id !== id && all[c.id]).map(c => {
    const other = all[c.id]!, named = (a: Texts, b: string) => Number(a.pairs.some(([one]) => one === b));
    return {id: c.id, lock: c.lock, score: linksBetween(own, other).length + linksBetween(other, own).length + named(own, c.id) + named(other, id)};
  }).sort((a, b) => Number(!!a.lock) - Number(!!b.lock) || b.score - a.score);
}

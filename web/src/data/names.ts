import type {Build} from '../engine/types';
import type {ClassCard} from './load';

/** "Bloodripper", "Bloodripper and Berserker" or "Bloodripper and 3 more". */
export function classLine(ids: string[], classes: ClassCard[]): string {
  const names = ids.map(id => classes.find(c => c.id === id)?.name).filter(name => name !== undefined), [first, second] = names;
  return !first ? 'No class' : names.length > 2 ? `${first} and ${names.length - 1} more` : second ? `${first} and ${second}` : first;
}

export const firstSentence = (text = '') => text.split(/(?<=[.!?])\s/)[0]!;

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** What a build holds, in one sentence. */
export function partsLine(build: Build): string {
  const gear = [build.weapon, build.offhand, ...build.armor, ...build.curios.map(c => c.gear)].filter(g => g.item || g.parts);
  const skills = build.classes.reduce((sum, c) => sum + Object.keys(c.skills).length, 0);
  return `${some(skills, 'skill')}, ${some(gear.length, 'piece of gear', 'pieces of gear')}, ${some(build.spells.length, 'spell')} and ${some(build.passives.length, 'passive')}.`;
}

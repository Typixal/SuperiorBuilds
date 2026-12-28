// Where the player fixes what the pack would not allow.
import type {Build, Warning} from '../../engine/types';
import {ARMOR, plain, slotsOf, slotWarning} from './slots';

/** `at` is the class to look at. */
export type Fix = {to: string; at?: number; /** Only Advanced shows it. */ advanced?: true};

/** The step, and the place in it, that a warning is about. Undefined if it is about something that has no step. */
export function fixFor(build: Build, {place, text}: Warning, given: Record<string, number>): Fix | undefined {
  if (place === 'Spells' || place === 'Passives') return {to: `/build/${place.toLowerCase()}`};
  if (place === 'Pets') return {to: '/build/review#pets', advanced: true};
  if (place === 'Classes') {
    // "Hati: pick Fenrir or Odin" and "Reap needs Hunt first" name a skill.
    const [, skill] = text.match(/^(.+?)(?:: pick | needs .+ first\.$)/) ?? [], owner = skill ? build.classes.findIndex(c => c.skills[skill]) : -1;
    if (owner >= 0) return {to: '/build/skills', at: owner};
    const twice = build.classes.findLastIndex((c, n) => build.classes.findIndex(o => o.id === c.id) < n);
    return /twice/.test(text) && twice >= 0 ? {to: '/build/class', at: twice} : {to: '/build/class'};
  }
  const slots = slotsOf(build), same = slots.filter(s => (s.on === 'curio' ? plain(s.kind!) : s.on === 'armor' ? ARMOR[s.n]! : s.label).toLowerCase() === place.toLowerCase());
  const slot = same.find(s => /than the pack gives|unlock the/.test(text) && slotWarning(build, s, given)) ?? same[0];
  return slot && {to: `/build/gear?slot=${slot.key}`};
}

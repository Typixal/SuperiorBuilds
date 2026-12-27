// Spells and passives as choices, like the items for a place for gear.
import type {Doubt} from '../../data/gear';
import {passiveKind, passiveOf, passiveText, named, schoolOf, spellDoubt, NOT_RANKED} from '../../data/picks';
import {firstSentence} from '../../data/names';
import type {Build, Catalog, PassiveNode, Place} from '../../engine/types';
import type {Choice, Gains} from './choices';

/** The two lists of a build that hold as many as the player likes. */
export type PickKind = 'spells' | 'passives';
export const PICKS: Record<PickKind, {one: 'spell' | 'passive'; name: string; place: Place}> = {
  spells: {one: 'spell', name: 'Spells', place: {kind: 'spell'}},
  passives: {one: 'passive', name: 'Passives', place: {kind: 'passive'}},
};

export function spellChoices(catalog: Catalog, build: Build, gains?: Gains): Choice[] {
  const have = new Set(build.spells.map(s => s.id));
  return catalog.spells.map((spell): Choice => {
    const doubt = gains?.[spell.id] !== undefined && spellDoubt(spell) ? NOT_RANKED : undefined, gain = doubt ? undefined : gains?.[spell.id];
    return {
      id: spell.id, name: spell.name, icon: spell.icon, group: schoolOf(spell), kind: schoolOf(spell), mod: spell.mod, note: firstSentence(spell.text), cast: spell.cast || undefined, spell,
      gain, none: !gains || gain !== undefined ? undefined : doubt ? 'Not ranked' : spell.kind === 'none' ? 'Utility' : 'No numbers', doubt, worn: have.has(spell.id), put: b => { b.spells.push({id: spell.id, level: Math.max(1, spell.max), hits: 1}); },
    };
  });
}

/** Set for a node that the pack does not allow together with one of the build. */
export function conflict(node: PassiveNode, taken: PassiveNode[]): Doubt | undefined {
  const other = taken.find(t => t.code !== node.code && (t.conflicts.includes(node.code) || node.conflicts.includes(t.code)));
  return other && {short: `Not with ${other.name}`, mark: 'Conflict', title: `Cannot be taken with ${other.name}.`, text: 'The pack allows only one of the two.'};
}
export function passiveChoices(catalog: Catalog, build: Build, gains?: Gains): Choice[] {
  const taken = build.passives.map(p => passiveOf(catalog, p.code)).filter(n => n !== undefined);
  return catalog.passives.map((node): Choice => ({
    id: node.code, name: node.name, icon: node.icon, group: named(node.tree), kind: passiveKind(node), mod: `${node.points} points`, note: passiveText(node), node,
    gain: gains?.[node.code], doubt: conflict(node, taken), worn: taken.includes(node), put: b => { b.passives.push({code: node.code, choice: 0}); },
  }));
}
export const pickChoices = (of: PickKind, catalog: Catalog, build: Build, gains?: Gains) => (of === 'spells' ? spellChoices : passiveChoices)(catalog, build, gains);

/** Takes one out of the build, the last one if it is there twice. */
export function takeOut(build: Build, of: PickKind, id: string) {
  const n = of === 'spells' ? build.spells.findLastIndex(s => s.id === id) : build.passives.findLastIndex(p => p.code === id);
  if (n >= 0) build[of].splice(n, 1);
}

// What the pages say about a spell or a passive.
import type {Catalog, PassiveNode, Spell} from '../engine/types';
import type {Doubt} from './gear';

const TOO_CHEAP: Doubt = {short: 'Probably too high', mark: 'Unsure', title: 'DPS is probably too high.', text: 'The pack data has no cooldown for this spell, so the engine casts it every second.'};
/** The same in a list of spells to add, where a number made up like that would only mislead. */
export const NOT_RANKED = {short: 'Not ranked', mark: 'Not ranked', title: 'Not ranked.', text: 'The pack data has no cooldown for this spell, so nobody can say how much damage it adds.'} as const;
/** The engine knows by itself how often these can be cast. The same as `beam_share` in src/builder/dps.rs. */
const isBeam = (id: string) => /^superior_lib:(greater|lesser)_\w+_beam$/.test(id);
export const spellDoubt = ({id, cooldown}: Spell): Doubt | undefined => cooldown === null && !isBeam(id) ? TOO_CHEAP : undefined;

/** "beastmaster" as "Beastmaster". */
export const named = (id: string) => id.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
export const schoolOf = ({school}: Spell) => named(school) || 'No school';
export const passiveKind = ({tree, keystone}: PassiveNode) => `${named(tree)} ${keystone ? 'keystone' : 'notable'}`;

export const manaAt = ({mana, mana_per_level}: Spell, level: number) => mana === null ? null : mana + mana_per_level * (Math.max(1, level) - 1);
/** What is known about a spell at its highest level, as `[value, name]`. */
export function spellStats(spell: Spell): [value: string, name: string][] {
  const {max, cooldown, cast} = spell, mana = manaAt(spell, max);
  return [...(max > 0 ? [[String(max), max === 1 ? 'level' : 'levels'] as [string, string]] : []), ...(cooldown !== null ? [[`${cooldown}s`, 'cooldown'] as [string, string]] : []),
    ...(mana !== null ? [[String(mana), max > 1 ? `mana at level ${max}` : 'mana'] as [string, string]] : []), ...(cast ? [['', cast] as [string, string]] : [])];
}

/** The lines of a passive as sentences, without the signs of the game. */
export const passiveText = ({text}: Pick<PassiveNode, 'text'>) => text.split('\n').map(line => line.replace(/^\s*▸\s*/, '').replace(/\s*♡/g, '').trim()).filter(Boolean).map(line => /[.!?:]$/.test(line) ? line : `${line}.`).join(' ');
/** The same with what it gives, or what one picks from. */
export function passiveDetails(node: PassiveNode): string {
  const names = node.choices.map(c => c.name);
  return `${passiveText(node)}${names.length > 1 ? ` Pick one: ${names.slice(0, -1).join(', ')} or ${names.at(-1)}. The change in DPS is for the first.` : names.length ? ` Gives ${names[0]}.` : ''}`.trim();
}

const spells = new WeakMap<Catalog, Map<string, Spell>>(), passives = new WeakMap<Catalog, Map<string, PassiveNode>>();
function find<T>(known: WeakMap<Catalog, Map<string, T>>, catalog: Catalog, list: T[], id: (one: T) => string, wanted: string): T | undefined {
  let all = known.get(catalog);
  if (!all) known.set(catalog, all = new Map(list.map(one => [id(one), one])));
  return all.get(wanted);
}
export const spellOf = (catalog: Catalog, id: string) => find(spells, catalog, catalog.spells, s => s.id, id);
export const passiveOf = (catalog: Catalog, code: string) => find(passives, catalog, catalog.passives, n => n.code, code);

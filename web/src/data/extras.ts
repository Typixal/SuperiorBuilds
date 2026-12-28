// What a build holds beside classes, gear, spells and passives: elixirs, pets and stats typed in by hand.
import type {Bonus, Build, Op} from '../engine/types';

/** Pets are counted as stacks with this in front of their name. */
const PET = 'Pet: ';
export const petsOf = ({stacks}: Build): string[] => Object.keys(stacks).filter(name => name.startsWith(PET) && stacks[name]! > 0).map(name => name.slice(PET.length));

/** Adds a pet to a build, or takes it out. */
export function flipPet(b: Build, name: string) {
  if (b.stacks[PET + name]) delete b.stacks[PET + name];
  else b.stacks[PET + name] = 1;
}
/** Adds an elixir to a build, or takes it out. */
export function flipElixir(b: Build, id: string) {
  b.elixirs = b.elixirs.includes(id) ? b.elixirs.filter(other => other !== id) : [...b.elixirs, id];
}

/** The ways a stat can count, as the player reads them. */
export const OPS: [op: Op, name: string][] = [['+', 'Add'], ['%', 'Percent'], ['x', 'Multiply']];

/** A stat typed in by hand. `known` are the names of the engine. It may take others too, so they are no error. */
export function readBonus(known: string[], stat: string, op: Op, number: string): {bonus: Bonus; error?: undefined} | {error: string; bonus?: undefined} {
  const attr = stat.trim(), v = Number(number.trim().replace(',', '.').replace(/%$/, ''));
  if (!attr || !v || !Number.isFinite(v)) return {error: 'Write a stat and a number first.'};
  return {bonus: {attr: known.find(name => name.toLowerCase() === attr.toLowerCase()) ?? attr, op, v: op === '+' ? v : v / 100}};
}
/** Such as "+20% Attack damage". */
export function writeBonus({attr, op, v}: Bonus): string {
  const size = Math.abs(op === '+' ? v : v * 100).toLocaleString('en-US', {maximumFractionDigits: 2});
  return `${v < 0 ? '-' : '+'}${size}${op === '+' ? '' : '%'} ${attr}${op === 'x' ? ', multiplied' : ''}`;
}

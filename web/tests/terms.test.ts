import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {Term} from '../src/data/load';
import {marker, meaningOf} from '../src/data/terms';

const terms: Term[] = JSON.parse(readFileSync(new URL('../public/data/terms.json', import.meta.url), 'utf8')), mark = marker(terms);
const marked = (text: string, seen = new Set<string>()) => mark(text, seen).filter(part => typeof part !== 'string').map(term => (term as Term).name);

test('terms are found in a text, and the text stays whole', () => {
  const parts = mark('Melee hits have a 5% chance to add 1 level of Laceration for 2s.', new Set());
  expect(parts.map(p => typeof p === 'string' ? p : `[${p.name}]`)).toEqual(['Melee hits have a 5% chance to add 1 level of ', '[Laceration]', ' for 2s.']);
});
test('a term is marked only the first time in a panel', () => {
  const seen = new Set<string>();
  expect(marked('Laceration, then more Laceration.', seen)).toEqual(['Laceration']);
  expect(marked('Laceration again.', seen)).toEqual([]);
  expect(marked('Laceration in another panel.')).toEqual(['Laceration']);
});
test('the longest name wins, and parts of words do not count', () => {
  const long = terms.find(t => terms.some(u => u !== t && t.name.startsWith(`${u.name} `)))!;
  expect(marked(`It gives ${long.name} now.`)).toEqual([long.name]);
  expect(marked('Lacerations and xLaceration')).toEqual([]);
});
test('a term inside the name of a skill, a passive or a spell is not marked', () => {
  expect(marked('Marked For Death Condemns a target.')).toEqual([]);
  expect(marked('Sanguine Strikes adds Bleeding on Strikes.')).toEqual(['Strikes']);
});
test('an ordinary word that begins a sentence is not a term', () => {
  expect(marked('Power rises with bosses. Repeat kills do not count. Slow attacks.')).toEqual([]);
  expect(marked('Slow weapon')).toEqual([]);
  expect(marked('Hits apply Slow for 2s.')).toEqual(['Slow']);
  expect(marked('Slow'), 'alone it is the name').toEqual(['Slow']);
});
test('a meaning reads as one line', () => {
  expect(meaningOf({name: 'x', type: 'Effect', text: '▸ One thing.\n▸ Another.'})).toBe('One thing. Another.');
  expect(meaningOf({name: 'x', type: 'Term', text: 'Schools\n▸ Fire\n▸ Ice'})).toBe('Schools · Fire · Ice');
  expect(terms.map(meaningOf).filter(text => !text || /▸|\n/.test(text))).toEqual([]);
});

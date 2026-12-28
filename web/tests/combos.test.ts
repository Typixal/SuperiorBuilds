import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {Files} from '../src/data/load';
import {linksBetween, partnersOf} from '../src/data/combos';

const read = <N extends keyof Files>(name: N): Files[N] => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const {classes} = read('class-texts');

test('what one class creates is linked to what the other pays off', () => {
  const links = linksBetween(classes['bloodripper']!, classes['vampire']!);
  expect(links.find(l => l.effect === 'Bleeding')).toEqual({effect: 'Bleeding', made: ['Ripping Flesh', 'To the Bone', 'Blood Pact', 'Spray Of Blood'], used: expect.arrayContaining([expect.any(String)])});
});
test('a skill that wants any debuff is linked to every effect that counts as one', () => {
  const [id, wants] = Object.entries(classes).find(([, c]) => c.uses.some(([effect]) => effect === 'Any debuff'))!;
  const link = linksBetween(classes['bloodripper']!, wants).find(l => l.effect === 'Any debuff');
  expect([id, link?.made]).toEqual([id, expect.arrayContaining(['Ripping Flesh'])]);
});
test('partners are sorted by how much they share, those that not everyone can play last', () => {
  const partners = partnersOf('bloodripper', classes, read('classes'));
  expect(partners).toHaveLength(23);
  expect(partners.map(p => p.id)).not.toContain('bloodripper');
  const open = partners.filter(p => !p.lock), locked = partners.filter(p => p.lock);
  expect(partners).toEqual([...open, ...locked]);
  expect(open.map(p => p.score)).toEqual(open.map(p => p.score).sort((a, b) => b - a));
  expect(locked).toHaveLength(4);
});

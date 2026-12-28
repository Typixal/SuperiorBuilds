import {expect, test} from 'vitest';
import {flipElixir, flipPet, petsOf, readBonus, writeBonus} from '../src/data/extras';
import {sheetOf} from '../src/data/sheet';
import type {Bonus, Build} from '../src/engine/types';
import {catalog, evaluate, readyBuild} from './engine/real';

const read = (stat: string, op: Bonus['op'], number: string) => readBonus(catalog.attributes, stat, op, number);

test('elixirs and pets go on and off, and the engine counts them', () => {
  const b = readyBuild(0), was = evaluate(b).report.dps;
  flipPet(b, 'Crow');
  expect(petsOf(b)).toEqual(['Crow']);
  expect(evaluate(b).report.dps - was).toBeCloseTo(1);
  flipPet(b, 'Crow');
  expect([petsOf(b), b.stacks]).toEqual([[], {}]);
  flipElixir(b, 'duelists_edge_elixir');
  expect(b.elixirs).toEqual(['blood_affinity_elixir']);
  expect(evaluate(b).report.dps).toBeLessThan(was - 100);
  flipElixir(b, 'duelists_edge_elixir');
  expect(evaluate(b).report.dps).toBeCloseTo(was);
});

test('a stat typed in by hand is read as the engine takes it', () => {
  expect(read(' attack DAMAGE ', '%', '20')).toEqual({bonus: {attr: 'Attack damage', op: '%', v: 0.2}});
  expect(read('Armor', '+', '-3')).toEqual({bonus: {attr: 'Armor', op: '+', v: -3}});
  expect(read('Attack damage', 'x', '50')).toEqual({bonus: {attr: 'Attack damage', op: 'x', v: 0.5}});
  expect(read('Food', '+', '1'), 'the engine may know more than its list').toEqual({bonus: {attr: 'Food', op: '+', v: 1}});
  for (const [stat, number] of [['', '20'], ['Armor', ''], ['Armor', '0'], ['Armor', 'many']] as const) expect(read(stat, '+', number)).toEqual({error: 'Write a stat and a number first.'});
});

test('it is written as the player typed it', () => {
  const write = (attr: string, op: Bonus['op'], v: number) => writeBonus({attr, op, v});
  expect(write('Attack damage', '%', 0.2)).toBe('+20% Attack damage');
  expect(write('Armor', '+', -3)).toBe('-3 Armor');
  expect(write('Attack damage', 'x', 0.125)).toBe('+12.5% Attack damage, multiplied');
});

test('a build page names the pets and the extra stats, and a build without them has no such list', () => {
  const sheet = (change: (b: Build) => void) => { const b = readyBuild(0); change(b); return sheetOf(catalog, b, evaluate(b)); };
  expect(sheet(b => { flipPet(b, 'Crow'); b.extra.push({attr: 'Armor', op: '+', v: 5}); })).toMatchObject({pets: ['Crow'], extra: ['+5 Armor']});
  expect(Object.keys(sheet(() => {}))).not.toEqual(expect.arrayContaining(['pets']));
  expect(Object.keys(sheet(() => {}))).not.toEqual(expect.arrayContaining(['extra']));
});

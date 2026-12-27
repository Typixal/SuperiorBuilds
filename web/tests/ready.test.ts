// The filters of the list of ready builds.
import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {ClassCard, ReadyBuild} from '../src/data/load';
import {readFilters, sift} from '../src/pages/Builds/filters';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const builds: ReadyBuild[] = read('builds'), classes: ClassCard[] = read('classes');
const find = (address: string) => sift(builds, classes, readFilters(new URLSearchParams(address), classes));
const names = (address: string) => find(address).list.map(b => b.name);

test('without filters every build shows, in the order of the pack', () => {
  const {list, counts} = find('');
  expect(list).toHaveLength(65);
  expect(list[0]!.name).toBe('Execution chain');
  expect(counts).toEqual({all: 65, class: 24, pair: 5, mechanic: 25, guide: 11});
});
test('filters combine, and the numbers of the kinds follow them', () => {
  const {list, counts} = find('class=bloodripper&kind=mechanic');
  expect(list.length).toBeGreaterThan(0);
  expect(list.every(b => b.classes.includes('bloodripper') && b.kind === 'mechanic')).toBe(true);
  expect(counts.mechanic).toBe(list.length);
  expect(counts.all).toBe(counts.class + counts.pair + counts.mechanic + counts.guide);
  expect(counts.all).toBeLessThan(65);
});
test('the playstyle is that of the main class', () => {
  const tanks = classes.filter(c => c.tags.includes('Tank')).map(c => c.id);
  expect(names('style=Tank').length).toBeGreaterThan(0);
  expect(find('style=Tank').list.every(b => tanks.includes(b.classes[0]!))).toBe(true);
});
test('class points in three steps, without builds that have none', () => {
  const points = (address: string) => find(address).list.map(b => b.cost.points), all = ['low', 'middle', 'high'].map(cost => points(`cost=${cost}`));
  expect(Math.max(...all[0]!)).toBeLessThan(200);
  expect(Math.min(...all[0]!)).toBeGreaterThan(0);
  expect([Math.min(...all[1]!) >= 200, Math.max(...all[1]!) <= 350, Math.min(...all[2]!) > 350]).toEqual([true, true, true]);
  expect(all.flat()).toHaveLength(64);
});
test('the search needs every word, and looks at names, classes, reasons and weak points', () => {
  expect(names('q=execution')).toContain('Execution chain');
  expect(names('q=BERSERKER chain')).toContain('Execution chain');
  expect(names('q=ragnarok')).toContain('Execution chain');
  expect(names('q=last skill in its tree')).toContain('Execution chain');
  expect(names('q=zzz')).toEqual([]);
});
test('sorting', () => {
  const most = find('sort=damage').list.map(b => b.dps);
  expect(most).toEqual([...most].sort((a, b) => b - a));
  const cheap = find('sort=points').list;
  expect(cheap[0]!.cost.points).toBe(11);
  expect(cheap.at(-1)!.cost.points, 'one without class points comes last').toBe(0);
  expect(names('sort=name')).toEqual([...names('sort=name')].sort((a, b) => a.localeCompare(b)));
});
test('an address with unknown values shows everything', () => {
  expect(names('class=paladin&style=Lazy&cost=1&kind=x&sort=y')).toHaveLength(65);
});

import {expect, test} from 'vitest';
import {compareRows} from '../src/pages/Compare/compare';
import type {Build} from '../src/engine/types';
import {catalog, evaluate, readyBuild} from './engine/real';

const side = (build: Build) => ({build, result: evaluate(build)});
const groups = (a: Build, b: Build) => Object.fromEntries(compareRows(catalog, side(a), side(b)).map(g => [g.title, g.rows]));
const chain = readyBuild(0), stalker = readyBuild(19);

test('damage and ratings, with the better side named', () => {
  const all = groups(chain, stalker);
  expect(all['Damage']![0]).toEqual({name: 'DPS', a: '764', b: '601', better: 'a'});
  expect(all['Damage']!.map(r => r.name)).toEqual(['DPS', 'DPS in the first 10 seconds']);
  expect(all['Ratings']!.map(r => r.name)).toEqual(['Damage', 'Toughness', 'Healing', 'Mobility', 'Range', 'Control']);
  expect(all['Ratings']![0]).toEqual({name: 'Damage', a: '5', b: '4.5', better: 'a'});
});

test('the whole group counts only where the target is one', () => {
  const group = catalog.targets.find(t => t.count === 5)!, rows = groups({...chain, target: group}, {...stalker, target: group})['Damage']!;
  expect(rows.map(r => r.name)).toEqual(['DPS', 'DPS in the first 10 seconds', 'DPS on the whole group']);
});

test('classes and costs, where less is no gain', () => {
  const rows = groups(chain, stalker)['What it takes']!;
  expect(rows[0]).toMatchObject({name: 'Classes', a: 'Bloodripper, Berserker'});
  expect(rows[1]).toMatchObject({name: 'Class points', a: '131'});
  expect(rows.every(r => r.better === undefined)).toBe(true);
});

test('only gear that differs shows, with curios by kind', () => {
  const other = structuredClone(chain);
  other.armor[3].item = '';
  other.curios.find(c => c.slot === 'back')!.gear.item = '';
  const {Gear: rows} = groups(chain, other);
  expect(rows!.map(r => r.name)).toEqual(['Boots', 'Back']);
  expect(rows!.every(r => r.a !== 'None' && r.b === 'None')).toBe(true);
});

test('a hidden class is not named', () => {
  const paladin = structuredClone(chain);
  paladin.classes[1]!.id = 'paladin';
  expect(groups(paladin, chain)['What it takes']![0]).toMatchObject({a: 'Bloodripper, Not on this site'});
});

test('two equal builds have no differences to list', () => {
  const all = compareRows(catalog, side(chain), side(structuredClone(chain)));
  expect(all.map(g => g.title)).toEqual(['Damage', 'Ratings', 'What it takes', 'Good at and watch out for']);
  expect(all.flatMap(g => g.rows).every(r => r.better === undefined)).toBe(true);
});

test('stats that differ name the better side', () => {
  const bare = structuredClone(chain);
  bare.armor[1].item = '';
  const rows = groups(chain, bare)['Stats that differ']!, armor = rows.find(r => r.name === 'Armor')!;
  expect(armor.better).toBe('a');
});

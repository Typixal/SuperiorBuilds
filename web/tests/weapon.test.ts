import {expect, test} from 'vitest';
import {placesIn, withPart} from '../src/data/parts';
import type {Build, Gear} from '../src/engine/types';
import {choicesFor, placesOf, shapeChoices, swapsFor} from '../src/pages/Builder/choices';
import {slotAt} from '../src/pages/Builder/slots';
import {classWeapons, makeOf, materialTiles, partRow, shapeGroups} from '../src/pages/Builder/weapon';
import {catalog, evaluate, rank, readyBuild, summaries} from './engine/real';

const chain = readyBuild(0), names = ['Bloodripper', 'Berserker'], [weapon, offhand, helmet] = ['weapon', 'offhand', 'helmet'].map(key => slotAt(chain, key)) as [ReturnType<typeof slotAt>, ReturnType<typeof slotAt>, ReturnType<typeof slotAt>];
const none: Gear = {item: '', parts: null, affixes: [], gems: [], enchants: []}, sword = {...none, item: 'minecraft:diamond_sword'}, made = chain.weapon;

test('the side that opens fits what the slot holds, and an empty weapon slot asks', () => {
  expect(makeOf(weapon, none, null)).toBe('ask');
  expect(makeOf(weapon, made, null)).toBe('shape');
  expect(makeOf(weapon, sword, null)).toBe('ready');
  expect(makeOf(offhand, none, null), 'no ready build uses a modular one').toBe('ready');
  expect(makeOf(offhand, made, null)).toBe('shape');
  expect(makeOf(helmet, none, 'shape')).toBeNull();
});

test('the address chooses the side, but there are no parts without a shape', () => {
  expect(makeOf(weapon, made, 'ready')).toBe('ready');
  expect(makeOf(weapon, sword, 'material')).toBe('material');
  expect(makeOf(weapon, made, 'parts')).toBe('parts');
  expect(makeOf(weapon, sword, 'parts')).toBe('shape');
  expect(makeOf(weapon, none, 'nonsense')).toBe('ask');
});

test('each class of the build has one weapon to start with', () => {
  const of = (...classes: string[]) => classWeapons(catalog, classes).map(w => `${w.weapon.name}: ${w.classes.join(' and ')}`);
  expect(of('bloodripper', 'berserker')).toEqual(['War Sickle: Bloodripper', 'Throwing Axe: Berserker']);
  expect(of('pirate', 'gunslinger'), 'the one that the class is said to use').toEqual(['Flintlock: Pirate', 'Six Shooter: Gunslinger']);
  expect(of('battlemage', 'runeweaver'), 'one button for both').toEqual(['Runic Conductor: Battlemage and Runeweaver']);
  expect(of()).toEqual([]);
  expect(of('gone')).toEqual([]);
});

const gains = Object.fromEntries(catalog.weapons.map((w, n) => [w.id, w.name === 'Dirk' ? 500 : w.name === 'War Sickle' ? 3 : w.name === 'Throwing Axe' ? 9 : -n]));
test('shapes of the own classes come first, then the groups and the shapes in them by gain', () => {
  const groups = shapeGroups(catalog, names, gains, '', '');
  expect(groups[0]).toMatchObject({name: 'For your classes'});
  expect(groups[0]!.list.map(w => w.name)).toEqual(['Throwing Axe', 'War Sickle']);
  expect(groups.slice(1, 3).map(g => g.name)).toEqual(['Daggers and sickles', 'Swords']);
  expect(groups[1]!.list.map(w => w.name)).toEqual(['Dirk', 'Dagger', 'Sickle']);
  expect(groups.flatMap(g => g.list)).toHaveLength(63);
  expect(shapeGroups(catalog, names, undefined, '', '').flatMap(g => g.list), 'also before the numbers are there').toHaveLength(63);
});

test('shapes are found by name and by class, and by kind', () => {
  const find = (text: string, kind = '') => shapeGroups(catalog, names, gains, text, kind).flatMap(g => g.list.map(w => w.name)).sort();
  expect(find('kensei')).toEqual(['Katana']);
  expect(find('SICKLE')).toEqual(['Sickle', 'War Sickle']);
  expect(find('', 'Whips and hooks')).toEqual(['Hookshot', 'Whip']);
  expect(find('zweihander'), 'without its dots').toEqual(['Zweihänder']);
  expect(find('axe', 'Whips and hooks')).toEqual([]);
});

test('materials come with the best first, and only those of the game if wanted', () => {
  const gains = rank(chain, {kind: 'material', on: 'weapon', path: [], whole: true}), all = materialTiles(catalog, chain.weapon.parts!, gains, false), shown = all.map(m => Math.round(m.gain!));
  expect(all).toHaveLength(Object.keys(gains).length);
  expect(shown).toEqual(shown.toSorted((a, b) => b - a));
  expect(all[0]!.name).toBe('Charged Auric Ingot');
  expect(all.filter(m => m.on).map(m => m.name)).toEqual(['Diamond']);
  const basic = materialTiles(catalog, chain.weapon.parts!, gains, true);
  expect(basic[0]!.name).toBe('Netherite');
  expect(basic.length).toBeLessThan(80);
  expect(materialTiles(catalog, chain.weapon.parts!, undefined, true).length, 'also before the numbers are there').toBe(basic.length);
});

test('the options of a place come with the best first and "None" last', () => {
  const whole = chain.weapon.parts!, pommel = placesIn(catalog, whole)[1]!, ids = [...pommel.options, null], at = ids.map(id => ({...chain, weapon: {...chain.weapon, parts: withPart(catalog, whole, pommel, id)}}));
  const now = evaluate(chain).report.dps, dps = summaries(at), found = Object.fromEntries(ids.map((id, n) => [`1 ${id ?? ''}`, dps[n]! - now]));
  const row = partRow(catalog, whole, pommel, found);
  expect(row.map(o => o.name)[0]).toBe('Cross Pommel');
  expect(row[0]!.does).toBe('+0.09 attack speed, +1.63 armor, +19.8% attack damage');
  expect(row.at(-1)).toMatchObject({name: 'None', on: true, id: null});
  expect(row.filter(o => o.on)).toHaveLength(1);
  expect(partRow(catalog, whole, placesIn(catalog, whole)[0]!, {}).map(o => o.name), 'a blade needs a guard').not.toContain('None');
});

test('no modular weapon is among the ready-made ones, but the best swap may be one', () => {
  const items = choicesFor(catalog, chain, weapon, rank(chain, placesOf(chain, weapon)[0]!));
  expect(items.some(c => c.parts)).toBe(false);
  expect(items).toHaveLength(677);
  const crossed = {...chain, weapon: {...chain.weapon, parts: withPart(catalog, chain.weapon.parts!, placesIn(catalog, chain.weapon.parts!)[1]!, 'pommel_cross')}} as Build;
  const shapes = shapeChoices(catalog, crossed, weapon, Object.fromEntries(catalog.weapons.map(w => [w.id, 1])));
  expect(shapes).toHaveLength(63);
  expect(shapes.filter(c => c.worn).map(c => c.name)).toEqual(['Diamond War Sickle']);
  const katana = shapes.find(c => c.name === 'Diamond Katana')!, b = structuredClone(crossed);
  katana.put(b);
  expect(b.weapon.gems, 'gems stay').toHaveLength(3);
  expect(placesIn(catalog, b.weapon.parts!)[1]!.part?.id, 'and so do the parts').toBe('pommel_cross');
  expect(shapeChoices(catalog, chain, helmet, {})).toEqual([]);
  expect(swapsFor([...items, ...shapes]).length).toBe(677 + 62);
});

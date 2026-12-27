import {expect, test} from 'vitest';
import {doubtOf, itemNote, itemText} from '../src/data/gear';
import type {Build, Catalog, Item, WrittenBonus} from '../src/engine/types';
import {byGain, choicesFor, swapsFor, type Choice} from '../src/pages/Builder/choices';
import {browseTitle, slotAt, slotsOf} from '../src/pages/Builder/slots';

const item = (more: Partial<Item>): Item => ({
  id: 'x', name: 'X', mod: 'Mod', category: 'Weapon', kind: 'Sword', damage: 7, speed: 1.6, armor: 0, toughness: 0, knockback: 0, stats: [], text: '', sources: [], slots: [], icon: null, ...more,
});
const stat = (text: string) => ({attr: '', op: '+', v: 1, text}) as WrittenBonus;
const gear = (id = '') => ({item: id, parts: null, affixes: [], gems: [], enchants: []});
const build = (...curios: [string, string?][]) => ({weapon: gear(), offhand: gear(), armor: [gear(), gear(), gear(), gear()], curios: curios.map(([slot, id]) => ({slot, gear: gear(id)}))}) as unknown as Build;

test('the text of an item reads without the signs of the game', () => {
  expect(itemText('Unique Effect: Chains of the Furnace Weapon hits can brand enemies. ꭀ On Right Click: Bind nearby enemies. ⌛ 0s ꭁ')).toBe('Chains of the Furnace: Weapon hits can brand enemies. Right click: Bind nearby enemies.');
  expect(itemText('Unique Effect: Ember Ire ꭀ Hold Right Click: Channel energy.')).toBe('Ember Ire: Hold right click: Channel energy.');
  expect(itemText('ꭁ ꭈ ꭉ Greater For in-game docs, install: Oracle Index')).toBe('');
});

test('one line says what matters about an item', () => {
  expect(itemNote(item({stats: ['+5 Attack damage', '+15% Attack speed', '+1 Luck'].map(stat), text: 'Never shown.'}))).toBe('+5 Attack damage, +15% Attack speed');
  expect(itemNote(item({armor: 5, toughness: 4}))).toBe('5 armor, 4 toughness');
  expect(itemNote(item({text: 'Unique Effect: Galeforce While you are near to your twister, gain Haste. More.'}))).toBe('While you are near to your twister, gain Haste.');
  expect(itemNote(item({}))).toBe('7 damage, 1.6 speed');
});

test('a weapon without a speed is doubtful', () => {
  expect(doubtOf(item({speed: null}))?.short).toBe('Probably too high');
  expect(doubtOf(item({text: 'Creative Mode only'}))?.short).toBe('Creative Mode only');
  expect(doubtOf(item({}))).toBeUndefined();
  expect(doubtOf(item({damage: null, speed: null}))).toBeUndefined();
});

test('places have a name and an address, with a number if there are several', () => {
  const b = build(['back'], ['ring'], ['charm'], ['ring'], ['familiar_trinket']);
  expect(slotsOf(b).map(s => `${s.key}: ${s.label}`)).toEqual(['weapon: Weapon', 'offhand: Offhand', 'helmet: Helmet', 'chestplate: Chestplate', 'leggings: Leggings', 'boots: Boots',
    'back: Back', 'ring-1: Ring 1', 'charm: Charm', 'ring-2: Ring 2', 'familiar_trinket: Familiar trinket']);
  expect(slotAt(b, 'ring-2')).toMatchObject({on: 'curio', n: 3});
  expect(slotAt(b, 'ring').key, 'a second one was added since').toBe('ring-1');
  expect(slotAt(b, 'charm-1').key, 'the second one is gone').toBe('charm');
  expect(slotAt(b, 'belt-7').key).toBe('weapon');
  expect(slotAt(b, null).key).toBe('weapon');
  expect(browseTitle(slotAt(b, 'ring-2')).name).toBe('Ring');
  expect(browseTitle(slotAt(b, 'helmet')).name).toBe('Helmets');
});

const choice = (name: string, gain: number, more: Partial<Choice> = {}) => ({id: name, name, gain, ...more}) as Choice;
test('doubtful items come after all others, and equal ones by their armor', () => {
  const doubt = {short: '', title: '', text: ''}, list = [choice('Fast', 900, {doubt}), choice('Loss', -5), choice('Plain', 0), choice('Tough', 0.2, {item: item({armor: 8})}), choice('Best', 50), choice('Faster', 950, {doubt})];
  expect(list.sort(byGain).map(c => c.name)).toEqual(['Best', 'Tough', 'Plain', 'Loss', 'Faster', 'Fast']);
});

test('swaps leave out what is worn, also in another curio slot', () => {
  const ring = (id: string) => item({id, name: id, category: 'Curio', kind: 'Ring', damage: null, speed: null, slots: ['ring']});
  const catalog = {items: [ring('a'), ring('b'), ring('c'), ring('d'), item({id: 'sword'})], weapons: []} as unknown as Catalog, b = build(['ring', 'a'], ['ring', 'b']), slot = slotAt(b, 'ring-1');
  const all = choicesFor(catalog, b, slot, 'diamond', [{a: 0, b: 9, c: 3, d: 5}]);
  expect(all.map(c => c.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(all.find(c => c.id === 'a')!.worn).toBe(true);
  expect(swapsFor(b, slot, all).map(c => c.id)).toEqual(['d', 'c']);
  all[2]!.put(b.curios[0]!.gear);
  expect(b.curios[0]!.gear.item).toBe('c');
});

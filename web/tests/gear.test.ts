import {expect, test} from 'vitest';
import {doubtOf, itemNote, itemText, statsOf} from '../src/data/gear';
import type {Build, Catalog, Item, WrittenBonus} from '../src/engine/types';
import {byGain, choicesFor, swapsFor, type Choice} from '../src/pages/Builder/choices';
import {curioGroups, findIn} from '../src/pages/Builder/gearViews';
import {browseTitle, inOrder, slotAt, slotsOf, slotWarning} from '../src/pages/Builder/slots';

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
  const doubt = {short: '', mark: '', title: '', text: ''}, list = [choice('Fast', 900, {doubt}), choice('Loss', -5), choice('Plain', 0), choice('Tough', 0.2, {item: item({armor: 8})}), choice('Best', 50), choice('Faster', 950, {doubt})];
  expect(list.sort(byGain).map(c => c.name)).toEqual(['Best', 'Tough', 'Plain', 'Loss', 'Faster', 'Fast']);
});

test('what shows as +2 comes before what shows as +1, however close they are', () => {
  expect([choice('Amulet of Torture', 1.4), choice('Necklace of Anguish', 1.6)].sort(byGain).map(c => c.name)).toEqual(['Necklace of Anguish', 'Amulet of Torture']);
});

test('swaps leave out what is worn in this place', () => {
  const ring = (id: string) => item({id, name: id, category: 'Curio', kind: 'Ring', damage: null, speed: null, slots: ['ring']});
  const catalog = {items: [ring('a'), ring('b'), ring('c'), ring('d'), item({id: 'sword'})], weapons: []} as unknown as Catalog, b = build(['ring', 'a'], ['ring', 'b']), slot = slotAt(b, 'ring-1');
  const all = choicesFor(catalog, b, slot, 'diamond', [{a: 0, b: 9, c: 3, d: 5}]);
  expect(all.map(c => c.id)).toEqual(['a', 'b', 'c', 'd']);
  expect(all.find(c => c.id === 'a')!.worn).toBe(true);
  expect(swapsFor(all).map(c => c.id)).toEqual(['b', 'd', 'c']);
  all[2]!.put(b.curios[0]!.gear);
  expect(b.curios[0]!.gear.item).toBe('c');
});

test('every number of an item is there: its own first, then its bonuses', () => {
  expect(statsOf(item({damage: 7.5, speed: 3.9, stats: [stat('+6 Attack speed')]}))).toEqual([['7.5', 'damage'], ['3.9', 'attack speed'], ['+6', 'Attack speed']]);
  expect(statsOf(item({damage: null, speed: null, armor: 3, toughness: 2, knockback: 10, stats: [stat('Fire resistance')]}))).toEqual([['3', 'armor'], ['2', 'toughness'], ['10%', 'knockback resistance'], ['', 'Fire resistance']]);
});

test('curio places have a fixed order, and unknown kinds come last by name', () => {
  const b = build(['zeal'], ['warp_device'], ['curio'], ['talent'], ['feet'], ['ring'], ['charm'], ['ring'], ['necklace'], ['back'], ['head']);
  expect(inOrder(slotsOf(b).filter(s => s.on === 'curio')).map(s => s.key)).toEqual(['necklace', 'head', 'back', 'ring-1', 'ring-2', 'charm', 'feet', 'talent', 'warp_device', 'curio', 'zeal']);
});

test('a place says so when the pack does not give it', () => {
  const b = build(['ring'], ['ring'], ['ring'], ['spellstone'], ['scroll'], ['scroll']), given = {ring: 2};
  expect(slotsOf(b).filter(s => s.on === 'curio').map(s => slotWarning(b, s, given))).toEqual([undefined, undefined, 'Extra slot, more than the pack gives', 'Unlock this slot first', 'Extra slot, more than the pack gives', 'Extra slot, more than the pack gives']);
  expect(slotWarning(b, slotAt(b, 'weapon'), given)).toBeUndefined();
});

test('curios come in three groups, and a place without an answer stays with those that can add damage', () => {
  const b = build(['ring', 'a'], ['charm'], ['belt'], ['necklace'], ['head']), best = new Map([['ring', 0], ['charm', 5], ['belt', 0], ['necklace', 1]]);
  const keys = Object.fromEntries(Object.entries(curioGroups(b, slot => best.get(slot.key))).map(([name, slots]) => [name, slots.map(s => s.key)]));
  expect(keys).toEqual({worn: ['ring'], able: ['necklace', 'head', 'charm'], idle: ['belt']});
});

test('searching keeps what has the words in its name, stats or text, and nothing else', () => {
  const list = [choice('Power Glove', 3, {item: item({name: 'Power Glove', stats: [stat('+15% Attack speed')]})}), choice('Claw', 2, {item: item({name: 'Claw', mod: 'Attack Speed Mod', stats: [stat('+5 Attack damage'), stat('+1 Movement speed')]})}),
    choice('Drum', 0, {item: item({name: 'Drum', text: 'Raises your  attack speed.'})}), choice('Iron Katana', 1, {note: 'Made of parts'})];
  expect(findIn(list, ' Attack  SPEED', false).map(c => c.name)).toEqual(['Power Glove', 'Drum']);
  expect(findIn(list, 'katana', false).map(c => c.name)).toEqual(['Iron Katana']);
  expect(findIn(list, 'attack speed', true).map(c => c.name)).toEqual(['Power Glove']);
  expect(findIn([choice('Enigma', 900, {doubt: {short: '', mark: '', title: '', text: ''}})], '', true), 'nobody knows whether it adds damage').toEqual([]);
});

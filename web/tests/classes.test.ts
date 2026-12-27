// The words of the class pages, and the list of classes with its filters.
import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {ClassCard, ClassNumbers} from '../src/data/load';
import {andList, fightsWith, growth, lossOf, nth, rangeOf, standing, steps, wordOf} from '../src/data/ratings';
import {readFilters, sift} from '../src/pages/Classes/filters';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const cards: ClassCard[] = read('classes'), numbers: ClassNumbers = read('class-numbers');
const card = (id: string) => cards.find(c => c.id === id)!, stands = (id: string) => standing(numbers.classes[id]!.ratings, card(id).tags);

test.each([[5, 'Excellent'], [4.5, 'Excellent'], [4, 'Strong'], [3.5, 'Strong'], [3, 'Fair'], [2.5, 'Fair'], [2, 'Weak'], [0.5, 'Weak'], [0, 'None found']])('a score of %s is %s', (score, word) => {
  expect(wordOf(score)).toBe(word);
});

test('best at, and little or no', () => {
  expect(stands('bloodripper')).toEqual({best: ['damage'], lacks: ['mobility']});
  expect(stands('stormborn')).toEqual({best: ['control', 'damage', 'toughness'], lacks: ['healing']});
  expect(stands('pirate')).toEqual({best: [], lacks: ['healing']});
});
test('a mobile class does not lack mobility', () => {
  expect(stands('vampire')).toEqual({best: ['healing', 'damage', 'mobility'], lacks: ['control']});
  expect(stands('disciple').lacks, 'tagged Mobile, though rated 0.5').toEqual(['healing', 'control']);
  expect(stands('battlemage').lacks, 'Support can be more than healing').toEqual(['healing']);
});
test('the range comes from the tags of the class', () => {
  expect(rangeOf(card('stormborn').tags)).toBe('Ranged');
  expect(rangeOf(card('conjurer').tags)).toBe('Melee');
  expect(rangeOf(card('berserker').tags)).toBe('Melee and ranged');
});
test.each([['War Sickle', 'Fights with a War Sickle'], ['Claws', 'Fights with Claws'], ['Six Shooter or Clockwork Rifle', 'Fights with a Six Shooter or Clockwork Rifle'], ['Axe', 'Fights with an Axe']])('the article for %s', (weapon, line) => {
  expect(fightsWith(weapon)).toBe(line);
});
test('lists and places in words', () => {
  expect([andList([]), andList(['a']), andList(['a', 'b']), andList(['a', 'b', 'c'])]).toEqual(['', 'a', 'a and b', 'a, b and c']);
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 24].map(nth)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '24th']);
});

const values = (id: string, skill: string) => numbers.classes[id]!.skills[skill]!.values;
test('how a value grows', () => {
  expect(growth(['5%', '10%', '15%', '20%', '25%'])).toEqual({from: '5%', to: '25%'});
  expect(growth(['60s', '60s', '60s', '60s', '60s']), 'the same at every rank').toBeNull();
  expect(growth(['', '6s', '9s', '12s', '15s']), 'rank 1 is not known').toEqual({from: '', to: '15s'});
  expect(growth(values('plague_doctor', 'Pestilence').find(v => v.label.startsWith('Added'))!.ranks), 'every rank adds something else')
    .toEqual({list: 'Remedy, Bee, Support, Ender, Armor, Strength, Poison, Asbestos, Ethereal, Feral Bite, Undead, Health, Demon, Buccaneer, Ratinator, Psychic'});
  expect(growth(values('trickster', 'Shatterflask').find(v => v.label.startsWith('Added'))!.ranks)).toEqual({list: 'Weakness, Abyssal Curse, Bleeding, Gravity Well, Arcane Vulnerability'});
});
test('a skill that costs damage at low ranks says so', () => {
  const {gains} = numbers.classes['guardian']!.skills['Seraphim']!;
  expect(lossOf(gains)).toEqual({worst: Math.min(...gains!), ranks: 'at ranks 1 to 4'});
  expect(lossOf(numbers.classes['battlemage']!.skills['Battlefever']!.gains), 'it adds damage at rank 5').toBeNull();
  expect(lossOf(null)).toBeNull();
});

test('a skill in short: at most three values that grow', () => {
  const short = (id: string, skill: string) => steps(numbers.classes[id]!.skills[skill]!);
  expect(short('bloodripper', 'Ripping Flesh')).toEqual(['Laceration: Trigger chance 5%\u00a0→\u00a025%', 'Laceration: Duration 2s\u00a0→\u00a06s']);
  expect(short('bloodripper', 'Blood Pact'), 'without the cooldown, which stays the same').toHaveLength(2);
  expect(short('shinobi', 'Spiritbound Leap')).toContain('Forward launch speed (blocks/tick) 1.2\u00a0→\u00a01.6');
  for (const c of Object.values(numbers.classes)) for (const s of Object.values(c.skills)) expect(steps(s).length).toBeLessThanOrEqual(3);
});

const find = (address: string) => sift(cards, numbers, readFilters(new URLSearchParams(address)));
const names = (address: string) => find(address).list.map(c => c.name);

test('all 24 classes in the order of the pack, with the number of each playstyle', () => {
  expect(names('')).toHaveLength(24);
  expect(names('').slice(0, 3)).toEqual(['Kensei', 'Mercenary', 'Shaman']);
  expect(find('').counts).toEqual({all: 24, Melee: 16, Ranged: 11, Magic: 15, Mobile: 12, Companion: 9, Support: 5, Stealth: 5, Control: 5, Affliction: 5, Summoner: 3, Tank: 2, Utility: 2});
});
test('the search looks at names, roles, weapons and how a class plays, and needs every word', () => {
  expect(names('q=KATANA')).toEqual(['Kensei']);
  expect(names('q=executioner')).toEqual(['Bloodripper']);
  expect(names('q=necromancer')).toEqual(['Conjurer']);
  expect(names('q=mounted zip')).toEqual(['Nomad']);
  expect(names('q=paladin')).toEqual([]);
});
test('search and playstyle combine', () => {
  expect(names('style=Tank')).toEqual(['Guardian', 'Juggernaut']);
  expect(names('style=Tank&q=holy')).toEqual(['Guardian']);
  expect(find('q=holy').counts, 'the numbers follow the search').toMatchObject({all: 2, Tank: 1, Mobile: 1});
});
test('sorting by damage uses the DPS, by another rating the score and then the DPS', () => {
  expect(names('sort=damage').slice(0, 3)).toEqual(['Berserker', 'Bloodripper', 'Battlemage']);
  const {classes} = numbers, by = find('sort=mobility').list.map(c => [classes[c.id]!.ratings.find(r => r.name === 'Mobility')!.score, classes[c.id]!.dps]);
  expect(by).toEqual([...by].sort((a, b) => b[0]! - a[0]! || b[1]! - a[1]!));
  expect(names('sort=name').slice(0, 2)).toEqual(['Battlemage', 'Berserker']);
});
test('comparing starts with damage, and the cards with the order of the pack', () => {
  expect(names('view=compare')[0]).toBe('Berserker');
  expect(readFilters(new URLSearchParams('view=compare'))).toEqual({q: '', style: '', view: 'compare', sort: 'damage'});
  expect(readFilters(new URLSearchParams('view=x&style=Lazy&sort=y'))).toEqual({q: '', style: '', view: 'cards', sort: 'pack'});
  expect(names('view=compare&sort=pack')[0]).toBe('Kensei');
});

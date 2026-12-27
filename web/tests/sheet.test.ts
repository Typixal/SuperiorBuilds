// What a build page shows, for ready builds and for builds from a link.
import {expect, test} from 'vitest';
import {sheetOf} from '../src/data/sheet';
import type {Build} from '../src/engine/types';
import {catalog, evaluate, readyBuild} from './engine/real';

const sheet = (n: number, change: (b: Build) => void = () => {}) => {
  const build = readyBuild(n);
  change(build);
  return sheetOf(catalog, build, evaluate(build));
};

test('the numbers and words of a build', () => {
  const chain = sheet(0);
  expect(chain).toMatchObject({classes: ['bloodripper', 'berserker'], dps: 764, cost: {points: 131, passives: 30, power: 1}, target: 'Training dummy'});
  expect(chain.ratings.map(r => [r.name, r.score])).toEqual([['Damage', 5], ['Toughness', 2.5], ['Healing', 5], ['Mobility', 2.5], ['Range', 1.5], ['Control', 2]]);
  expect(chain.ratings[0]!.why).toBe('764 DPS on a training dummy');
  expect(chain.parts[0]).toEqual({name: 'Diamond War Sickle', share: 0.9226});
  expect(chain.parts).toHaveLength(4);
  expect(chain.strengths.length).toBeGreaterThan(0);
  expect(chain.exploits).toBeUndefined();
});
test('large numbers in the reasons have a comma', () => {
  expect(sheet(17).ratings[0]!.why).toBe('1,330 DPS on a training dummy');
});
test('gear in order, without empty places, with its parts, gems and affixes', () => {
  const {gear} = sheet(0);
  expect(gear.map(g => g.slot).slice(0, 7)).toEqual(['Weapon', 'Helmet', 'Chestplate', 'Leggings', 'Boots', 'Back', 'Belt']);
  expect(gear).toHaveLength(17);
  expect(gear[0]).toMatchObject({name: 'Diamond War Sickle', id: null, gems: [{name: 'Ballast Gem', rarity: 'mythic'}, {}, {}]});
  expect(sheet(57).gear[1]!.affixes).toHaveLength(4);
  expect(sheet(57).gear[1]!.affixes[0]).toEqual({name: expect.any(String), rarity: 'epic'});
  expect(sheet(0, b => { b.armor[0].enchants = [{id: catalog.enchants[0]!.id, level: 2}]; }).gear[1]!.enchants).toEqual([`${catalog.enchants[0]!.name} 2`]);
});
test('a weapon has the same name in its gear and in the damage it does', () => {
  const shotgun = sheet(10);
  expect(shotgun.gear[0]!.name).toBe('Diamond Shotgun');
  expect(shotgun.parts.map(p => p.name)).toContain('Diamond Shotgun');
});
test('of a modular weapon, only what is not standard is named', () => {
  expect(sheet(0).gear[0]!.parts).toEqual([]);
  expect(sheet(56).gear[0]!.parts).toEqual(['Runic Battery Pommel']);
  expect(sheet(0, b => { b.weapon.parts!.material = 'gold'; }).gear[0]!.parts).toEqual([expect.stringMatching(/^Golden .*Handle$/)]);
});
test('skills in the order of the class, with what is chosen in them', () => {
  const [, berserker] = sheet(0).skills;
  expect(berserker!.list.map(s => s.name).slice(0, 2)).toEqual(['Jörmungandr', 'Hati']);
  expect(berserker!.list.find(s => s.name === 'Hati')).toMatchObject({rank: 3, picks: ['Fenrir', 'Týr']});
  expect(berserker!.mastery).toEqual([]);
});
test('weapon mastery by name', () => {
  expect(sheet(14).skills[0]).toMatchObject({class: 'bloodripper', mastery: catalog.classes.find(c => c.id === 'bloodripper')!.mastery.map(tier => tier[0]!.name)});
});
test('spells, passives with their text and choice, small nodes and elixirs', () => {
  const chain = sheet(0);
  expect(chain.spells[0]).toMatchObject({name: 'Blood Slash', level: 5});
  expect(chain.passives.find(p => p.name === 'Lone Alpha')!.text).toMatch(/^60% more melee and non-spell projectile damage\. .*[^▸]$/);
  expect(chain.elixirs.map(e => e.name)).toEqual(['Blood Affinity Elixir', "Duelist's Edge Elixir"]);
  const beam = sheet(56), chosen = beam.passives.filter(p => p.choice);
  expect(chosen.length).toBeGreaterThan(0);
  expect(beam.small).toHaveLength(4);
  expect(beam.small[0]).toMatch(/^\d+ × /);
  expect(beam.exploits).toBe(true);
});
test('a class that this site leaves out keeps its place, without its skills', () => {
  const odd = sheet(0, b => { b.classes[1] = {id: 'no-such-class', skills: {Smite: 3}, picks: [], mastery: []}; });
  expect(odd.skills.map(s => [s.class, s.list.length])).toEqual([['bloodripper', 14], ['no-such-class', 0]]);
});
test('a build with nothing in it', () => {
  const none = sheet(0, b => { Object.assign(b, {classes: [], spells: [], passives: [], elixirs: [], curios: []}); for (const g of [b.weapon, b.offhand, ...b.armor]) Object.assign(g, {item: '', parts: null, gems: [], affixes: [], enchants: []}); });
  expect(none).toMatchObject({classes: [], gear: [], skills: [], spells: [], passives: [], small: [], elixirs: []});
});

import {expect, test} from 'vitest';
import {BASIC, basesFor, doesOf, extrasOf, fixedIn, freshWeapon, materialsOf, partsName, placesIn, reshape, shapeOf, withBase, withPart, withStuff, type PlaceIn} from '../src/data/parts';
import {withMaterial} from '../src/engine/logic.js';
import type {Build, Part} from '../src/engine/types';
import {catalog, evaluate, rank, readyBuild} from './engine/real';

const chain = readyBuild(0), sickle = chain.weapon.parts!;
const holding = (parts: Part | null): Build => ({...chain, weapon: {...chain.weapon, item: '', parts}});
const dps = (parts: Part | null) => Math.round(evaluate(holding(parts)).report.dps);
const shape = (name: string) => catalog.weapons.find(w => w.name === name)!;
const place = (whole: Part, name: string): PlaceIn => placesIn(catalog, whole).find(p => p.name === name)!;
const put = (whole: Part, name: string, id: string | null) => withPart(catalog, whole, place(whole, name), id);
const fresh = (name: string, material = 'diamond') => freshWeapon(catalog, shape(name), material);
const crossed = put(sickle, 'Pommel', 'pommel_cross');

test('the numbers of the brief: a Cross Pommel, and then netherite', () => {
  expect(dps(sickle)).toBe(764);
  expect(dps(crossed)).toBe(890);
  expect(dps(withMaterial(catalog, crossed, 'netherite'))).toBe(1005);
});

test('every shape is known by its own part, in any material and with any parts', () => {
  expect(catalog.weapons).toHaveLength(63);
  for (const weapon of catalog.weapons) {
    let whole = freshWeapon(catalog, weapon, 'iron');
    for (const {path, name, options, needed} of placesIn(catalog, whole)) {
      const at = placesIn(catalog, whole).find(p => p.path.join() === path.join())!;
      // A short barrel and a quickdraw grip make a Flintlock of a Muzzleloader, and others make a Muzzleloader of it.
      if (/Muzzleloader|Flintlock/.test(weapon.name)) break;
      for (const id of [...options, ...(needed ? [] : [null])]) expect(shapeOf(catalog, withPart(catalog, whole, at, id))?.weapon.name, `${weapon.name}, ${name}: ${id}`).toBe(weapon.name);
      whole = withPart(catalog, whole, at, options.at(-1)!);
    }
    expect(shapeOf(catalog, whole)!.weapon.name).toBe(weapon.name);
  }
});

test('a weapon is named after its shape, also with other parts', () => {
  for (const name of ['Cleaver', 'Mace', 'Saw', 'Hookshot', 'Glaive', 'Hammer']) {
    const pommel = put(fresh(name), 'Pommel', 'pommel_round');
    expect(partsName(catalog, pommel)).toBe(`Diamond ${name}`);
  }
  expect(partsName(catalog, fresh('Flintlock'))).toBe('Diamond Flintlock');
  expect(partsName(catalog, fresh('Muzzleloader'))).toBe('Diamond Muzzleloader');
  expect(partsName(catalog, put(fresh('Flintlock'), 'Barrel', 'firearm_barrel_long'))).toBe('Diamond Muzzleloader');
  expect(partsName(catalog, fresh('Whip'))).toBe('String Whip');
});

test('the places to choose leave out the base and the part that makes the shape', () => {
  expect(placesIn(catalog, sickle).map(p => [p.name, p.part?.id ?? null])).toEqual([['Guard', 'guard_normal'], ['Pommel', null], ['Grip', null]]);
  expect(placesIn(catalog, fresh('Halberd')).map(p => p.name)).toEqual(['Pommel', 'Grip', 'Foregrip']);
  expect(placesIn(catalog, fresh('Quarterstaff')).map(p => p.name)).toEqual(['Staff butt', 'Pommel', 'Grip', 'Foregrip']);
  expect(placesIn(catalog, fresh('Shuriken')).map(p => p.name)).toEqual(['Left blade', 'Right blade', 'Upper blade', 'Lower blade']);
  expect(placesIn(catalog, fresh('Knuckles'))).toEqual([]);
  expect(extrasOf(catalog, crossed)).toEqual(['Normal Guard', 'Cross Pommel']);
});

test('only guards and adapters that can hold the shape are offered, and it always needs one', () => {
  const guard = place(sickle, 'Guard');
  expect(guard.options).toHaveLength(10);
  expect(guard.options).not.toContain('blade_whip');
  expect(guard.options).not.toContain('detachable_guard');
  expect(guard.options).not.toContain('tool_adapter');
  expect(guard.needed).toBe(true);
  expect(place(sickle, 'Pommel').needed).toBe(false);
  expect(place(fresh('Throwing Axe'), 'Guard')).toMatchObject({options: ['tool_adapter'], needed: true});
  expect(placesIn(catalog, fresh('Six Shooter')).map(p => p.needed), 'a gun without a stock or a barrel does not work').toEqual([true, true]);
});

test('a new guard keeps the blade, and a new part gets the material of the weapon', () => {
  const winged = put(withMaterial(catalog, sickle, 'netherite') as Part, 'Guard', 'guard_winged');
  expect(partsName(catalog, winged)).toBe('Netherite War Sickle');
  expect(winged.slots[0]).toMatchObject({id: 'guard_winged', material: 'netherite', slots: {0: {id: 'blade_war_sickle', material: 'netherite'}}});
  expect(put(winged, 'Pommel', 'pommel_cross').slots[1]).toMatchObject({material: 'netherite'});
  expect(put(crossed, 'Pommel', null).slots).not.toHaveProperty('1');
  expect(crossed.slots, 'nothing is changed in place').toHaveProperty('1');
  const bow = put(fresh('Crossbow'), 'Crossbow stave', 'crossbow_arms_short');
  expect(place(bow, 'String').part?.id, 'the string stays').toBe('crossbow_string_normal');
});

test('another shape keeps the material and each part that it also takes', () => {
  const katana = reshape(catalog, shape('Katana'), withMaterial(catalog, crossed, 'netherite') as Part);
  expect(partsName(catalog, katana)).toBe('Netherite Katana');
  expect(extrasOf(catalog, katana)).toEqual(['Normal Guard', 'Cross Pommel']);
  expect(place(katana, 'Pommel').part!.material).toBe('netherite');
  expect(extrasOf(catalog, reshape(catalog, shape('Hammer'), crossed)), 'another handle').toEqual(['Cross Pommel']);
  expect(extrasOf(catalog, reshape(catalog, shape('Knuckles'), crossed))).toEqual([]);
  const winged = put(sickle, 'Guard', 'guard_winged');
  expect(extrasOf(catalog, reshape(catalog, shape('Throwing Axe'), winged)), 'this guard cannot hold it').toEqual(['Tool Adapter']);
  expect(extrasOf(catalog, reshape(catalog, shape('Dirk'), winged))).toEqual(['Winged Guard']);
});

test('a part of another material keeps it in a new shape', () => {
  const mixed = structuredClone(crossed);
  mixed.slots[1]!.material = 'iron';
  mixed.slots[0]!.material = 'gold';
  const katana = reshape(catalog, shape('Katana'), mixed);
  expect([place(katana, 'Pommel').part!.material, place(katana, 'Guard').part!.material]).toEqual(['iron', 'gold']);
});

test('the base and the part that makes the shape can have a material of their own', () => {
  expect(fixedIn(catalog, crossed).map(p => [p.name, p.path])).toEqual([['Balanced Handle', []], ['War Sickle', ['0', '0']]]);
  expect(fixedIn(catalog, fresh('Knuckles')).map(p => p.name)).toEqual(['Handheld Grip', 'Knuckles']);
  expect(fixedIn(catalog, fresh('Crossbow')).map(p => p.name), 'the base is the shape').toEqual(['Crossbow Stock']);
  const handle = withStuff(crossed, [], 'netherite'), blade = withStuff(crossed, ['0', '0'], 'netherite');
  expect(handle).toEqual({...crossed, material: 'netherite'});
  expect([partsName(catalog, handle), partsName(catalog, blade), blade.material]).toEqual(['Diamond War Sickle', 'Netherite War Sickle', 'diamond']);
  expect(crossed.material, 'nothing is changed in place').toBe('diamond');
  expect([dps(sickle), dps(withStuff(sickle, [], 'netherite'))]).toEqual([764, 770]);
});

test('every part of all shapes can have a material of its own, and the ranking of it is what evaluate says', () => {
  for (const w of catalog.weapons) {
    const whole = freshWeapon(catalog, w, 'diamond'), own = [...placesIn(catalog, whole).filter(p => p.part), ...fixedIn(catalog, whole)].map(p => p.path.join());
    const count = (p: Part): number => 1 + Object.values(p.slots).reduce((n, c) => n + count(c), 0);
    expect(new Set(own).size, w.name).toBe(count(whole));
  }
  const build = holding(sickle), was = evaluate(build).report.dps, base = rank(build, {kind: 'material', on: 'weapon', path: []});
  for (const id of ['netherite', 'gold', 'oak']) expect(base[id]).toBeCloseTo(evaluate(holding(withStuff(sickle, [], id))).report.dps - was, 6);
});

test('a base of another material keeps it in a new shape, unless it makes the shape', () => {
  const mixed = withStuff(crossed, [], 'gold');
  expect(reshape(catalog, shape('Katana'), mixed)).toMatchObject({material: 'gold', slots: {0: {material: 'diamond'}}});
  expect(reshape(catalog, shape('Halberd'), mixed), 'also with another handle').toMatchObject({id: 'handle_polearm', material: 'gold'});
  expect(partsName(catalog, reshape(catalog, shape('Crossbow'), mixed))).toBe('Diamond Crossbow');
});

test('the material survives a shape that cannot have it', () => {
  const whip = reshape(catalog, shape('Whip'), withMaterial(catalog, sickle, 'netherite') as Part);
  expect(partsName(catalog, whip)).toBe('String Whip');
  expect(partsName(catalog, reshape(catalog, shape('Katana'), whip))).toBe('Netherite Katana');
});

test('every shape can be reached from every other one', () => {
  for (const from of catalog.weapons) {
    let whole = freshWeapon(catalog, from, 'iron');
    for (const {options, path} of placesIn(catalog, whole)) whole = withPart(catalog, whole, placesIn(catalog, whole).find(p => p.path.join() === path.join()) ?? placesIn(catalog, whole)[0]!, options.at(-1)!);
    for (const to of catalog.weapons) expect(shapeOf(catalog, reshape(catalog, to, whole))!.weapon.name, `from ${from.name}`).toBe(to.name);
  }
});

test('what a part does is counted with its material, as the engine does', () => {
  expect(doesOf(catalog, put(sickle, 'Guard', 'guard_winged'), 'guard_winged')).toBe('×1.85 attack speed');
  expect(doesOf(catalog, put(sickle, 'Guard', 'cutlass_guard'), 'cutlass_guard')).toBe('+0.2 attack speed, +0.2 armor');
  expect(doesOf(catalog, put(withMaterial(catalog, sickle, 'netherite') as Part, 'Guard', 'guard_dual_socket'), 'guard_dual_socket')).toBe('+30% spell resist');
  expect(doesOf(catalog, put(sickle, 'Grip', 'grip_normal'), 'grip_normal')).toBe('No stats listed');
  const wrong: string[] = [];
  for (const weapon of catalog.weapons) {
    let whole = freshWeapon(catalog, weapon, 'iron');
    for (const {name, options} of placesIn(catalog, whole)) { const at = placesIn(catalog, whole).find(p => p.name === name); if (at) whole = withPart(catalog, whole, at, options[0]!); }
    const {stats} = evaluate(holding(whole)).report;
    for (const {part} of placesIn(catalog, whole)) if (part) {
      const said = stats.flatMap(s => s.sources.filter(x => x.from.endsWith(`: ${catalog.parts[part.id]!.name}`)).map(x => Math.abs(parseFloat(x.text.replace(/[^\d.-]/g, '')))));
      const mine = [...doesOf(catalog, whole, part.id, Infinity).matchAll(/[\d.,]+/g)].map(m => parseFloat(m[0].replaceAll(',', '')));
      for (const n of said) if (!mine.some(m => Math.abs(m - n) <= 0.06 * Math.max(1, Math.abs(n))) && n >= 0.01) wrong.push(`${weapon.name}, ${part.id}: ${n} is not in ${doesOf(catalog, whole, part.id, Infinity)}`);
    }
  }
  expect(wrong).toEqual([]);
});

test('no text shows a formula', () => {
  for (const weapon of catalog.weapons) for (const at of placesIn(catalog, fresh(weapon.name))) for (const id of at.options)
    expect(doesOf(catalog, withPart(catalog, fresh(weapon.name), at, id), id), id).not.toMatch(/material|collect|[[\]*]|NaN/);
});

test('the materials of the game itself are all there, and nothing of a mod is among them', () => {
  const ids = catalog.materials.map(m => m.id), basic = ids.filter(id => BASIC.has(id));
  expect(basic.length).toBe(BASIC.size);
  expect(basic).toEqual(expect.arrayContaining(['netherite', 'diamond', 'iron', 'gold', 'copper', 'oak', 'stone', 'obsidian', 'bone', 'string', 'leather']));
  expect(ids.filter(id => /^(roacw|alexs|irons|iceandfire|eternal|twilight|create|quark|jewelry)/.test(id) && BASIC.has(id))).toEqual([]);
});

test('materials that nothing in the weapon can take are left out', () => {
  expect(materialsOf(catalog, sickle).map(m => m.id)).not.toContain('string');
  expect(materialsOf(catalog, fresh('Bow')).map(m => m.id)).toContain('string');
  expect(new Set(materialsOf(catalog, sickle).map(m => m.id))).toEqual(new Set(Object.keys(rank(chain, {kind: 'material', on: 'weapon', path: [], whole: true}))));
});

test('another handle keeps the blade and the parts that fit, and the engine counts it', () => {
  expect(basesFor(catalog, crossed).map(id => catalog.parts[id]!.name)).toEqual(['Bastion Handle', 'Counterweight Handle', 'Long Handle', 'Balanced Handle', 'Polearm Handle', 'Short Handle', 'Twin Handle']);
  const long = withBase(catalog, crossed, 'handle_long');
  expect(long).toEqual({...crossed, id: 'handle_long'});
  expect(partsName(catalog, long)).toBe('Diamond War Sickle');
  expect(dps(long)).not.toBe(dps(crossed));
  expect(crossed.id, 'nothing is changed in place').toBe('handle_normal');
  expect(extrasOf(catalog, long)).toContain('Long Handle');
  expect(extrasOf(catalog, crossed)).not.toContain('Balanced Handle');
  expect(withBase(catalog, crossed, 'handle_twin').slots, 'a pommel that does not fit goes').toEqual(sickle.slots);
  expect(withBase(catalog, withStuff(sickle, [], 'gold'), 'handle_twin').material).toBe('gold');
});

test('every handle leaves each weapon its shape, and a base that is the shape has no other', () => {
  for (const w of catalog.weapons) {
    const whole = fresh(w.name), bases = basesFor(catalog, whole);
    if (shapeOf(catalog, whole)!.path.length) expect(bases, w.name).toContain(whole.id);
    else expect(bases, w.name).toEqual([]);
    for (const id of bases) expect(shapeOf(catalog, withBase(catalog, whole, id))?.weapon.name, `${w.name}, ${id}`).toBe(w.name);
  }
  expect(basesFor(catalog, fresh('Bow')).map(id => catalog.parts[id]!.name)).toEqual(['Full-Capture Arrow Rest', 'Arrow Rest', 'Precision Arrow Rest']);
});

test('a handle the player chose stays in a new shape that takes it', () => {
  const twin = withBase(catalog, sickle, 'handle_twin');
  expect(reshape(catalog, shape('Katana'), twin).id).toBe('handle_twin');
  expect(reshape(catalog, shape('Halberd'), twin).id).toBe('handle_polearm');
  expect(reshape(catalog, shape('Katana'), sickle).id).toBe('handle_normal');
});

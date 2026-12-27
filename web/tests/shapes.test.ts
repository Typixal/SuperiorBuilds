// The numbers that the page shows for weapons made of parts, against what the engine says about the finished build.
import {expect, test} from 'vitest';
import {freshWeapon, placesIn, shapesOf, withPart} from '../src/data/parts';
import {materialsFor, withMaterial} from '../src/engine/logic.js';
import type {Build, Part} from '../src/engine/types';
import {catalog, evaluate, rank, readyBuild, summaries} from './engine/real';

const chain = readyBuild(0), holding = (parts: Part | null): Build => ({...chain, weapon: {...chain.weapon, item: '', parts}});
const dps = (parts: Part | null) => evaluate(holding(parts)).report.dps, tried = new Set<string>();
const shapes = shapesOf(catalog, null, 'diamond'), empty = dps(null), ranked = rank(holding(null), {kind: 'modular', on: 'weapon', material: 'diamond'});

test.each(catalog.weapons.map(w => [w.name, w] as const))('%s: put on, of another material, and with each other part', (_, weapon) => {
  const whole = freshWeapon(catalog, weapon, 'diamond'), now = dps(whole);
  expect(shapes[weapon.id]).toEqual(whole);
  expect(ranked[weapon.id]).toBeCloseTo(now - empty, 6);

  const all = [withMaterial(catalog, whole, 'iron'), withMaterial(catalog, whole, 'netherite'), ...placesIn(catalog, whole).flatMap(at => [...at.options, ...(at.needed ? [] : [null])].map(id => withPart(catalog, whole, at, id)))] as Part[];
  const quick = summaries(all.map(holding));
  all.forEach((parts, n) => expect(quick[n], JSON.stringify(parts)).toBeCloseTo(dps(parts), 6));

  // Ranking 330 materials takes a while, so each part is tried in the first weapon that has it.
  for (const {part, path, name} of placesIn(catalog, whole)) if (part && !tried.has(part.id)) {
    tried.add(part.id);
    const id = materialsFor(catalog, part.id).find((m: {id: string}) => m.id !== part.material)!.id, other = structuredClone(whole);
    path.reduce((p, key) => p.slots[key]!, other).material = id;
    expect(rank(holding(whole), {kind: 'material', on: 'weapon', path})[id], `${name} of ${id}`).toBeCloseTo(dps(other) - now, 6);
  }
});

test('the whole weapon of another material', () => {
  for (const name of ['War Sickle', 'Crossbow', 'Whip']) {
    const whole = freshWeapon(catalog, catalog.weapons.find(w => w.name === name)!, 'diamond'), gains = rank(holding(whole), {kind: 'material', on: 'weapon', path: [], whole: true});
    for (const [id, gain] of Object.entries(gains).filter((_, n) => n % 20 === 0)) expect(gain, `${name} of ${id}`).toBeCloseTo(dps(withMaterial(catalog, whole, id) as Part) - dps(whole), 6);
  }
});

import {expect, test} from 'vitest';
import {adds, choicesFor, materialOf, placesOf, swapsFor} from '../src/pages/Builder/choices';
import {slotsOf} from '../src/pages/Builder/slots';
import {catalog, rank, readyBuild} from './engine/real';

const chain = readyBuild(0);
const swaps = (key: string) => {
  const slot = slotsOf(chain).find(s => s.key === key)!, material = materialOf(chain);
  return swapsFor(choicesFor(catalog, chain, slot, material, placesOf(chain, slot, material).map(p => rank(chain, p))));
};

test('in every slot of "Execution chain" no shown number is higher than the one before it', () => {
  for (const {key} of slotsOf(chain)) {
    const list = swaps(key), sure = list.filter(c => !c.doubt), shown = sure.map(c => Math.round(c.gain!));
    expect(list.slice(0, sure.length), `${key}: doubtful ones come last`).toEqual(sure);
    expect(shown, key).toEqual(shown.toSorted((a, b) => b - a));
  }
}, 60000);

test('hands has 13 swaps, with what the other hand wears and without what this one does', () => {
  const list = swaps('hands-1');
  expect(list).toHaveLength(13);
  expect(list[0]).toMatchObject({name: 'Elemental Gauntlet'});
  expect(Math.round(list[0]!.gain!)).toBe(373);
  expect(list.map(c => c.name)).toContain('Chitin Claw');
  expect(list.map(c => c.name)).not.toContain('Blazing Grips');
});

test('places with the same kind and the same item are ranked once', () => {
  const asked = (key: string) => JSON.stringify(placesOf(chain, slotsOf(chain).find(s => s.key === key)!, 'diamond'));
  expect(asked('talent-1')).toBe(asked('talent-2'));
  expect(asked('hands-1')).not.toBe(asked('hands-2'));
  expect(new Set(slotsOf(chain).filter(s => s.on === 'curio').map(s => asked(s.key))).size, 'three kinds are there twice and empty').toBe(22);
});

test('something adds damage from what shows as +1', () => {
  expect([-3, 0, 0.4, 0.5, 1, 900].map(adds)).toEqual([false, false, false, true, true, true]);
  expect(adds(undefined)).toBe(false);
});

import {expect, test} from 'vitest';
import {passiveChoices, spellChoices, takeOut} from '../src/pages/Builder/picks';
import {byGain, factsOf, swapsFor, type Choice} from '../src/pages/Builder/choices';
import {findIn} from '../src/pages/Builder/gearViews';
import {fixFor} from '../src/pages/Builder/review';
import {manaAt, passiveText, spellDoubt} from '../src/data/picks';
import type {PassiveNode} from '../src/engine/types';
import {catalog, evaluate, rank, readyBuild} from './engine/real';

const chain = readyBuild(0), round = (list: Choice[]) => list.map(c => `${c.name} ${Math.round(c.gain!)}`);
const spells = spellChoices(catalog, chain, rank(chain, {kind: 'spell'})), passives = passiveChoices(catalog, chain, rank(chain, {kind: 'passive'}));
const spell = (name: string, mod = '') => catalog.spells.find(s => s.name === name && s.mod.includes(mod))!;

test('the best spells to add are those that the pack has all numbers for', () => {
  const list = swapsFor(spells);
  expect(round(list).slice(0, 4)).toEqual(['Summon Mini-Plaguebringer 93', 'Solar Chorus 87', 'Fossilized Fury 78', 'Summon Flameborn Knights 59']);
  expect(list.filter(c => c.doubt), 'those without a cooldown are not ranked').toEqual([]);
  expect(list.map(c => c.name)).not.toContain('Echoing Blood Strikes');
});

test('a spell without a cooldown can still be added, but shows no change in DPS', () => {
  const echo = spells.find(c => c.name === 'Echoing Blood Strikes')!, b = structuredClone(chain);
  expect(echo).toMatchObject({gain: undefined, none: 'Not ranked', doubt: {title: 'Not ranked.'}});
  expect([...spells].sort(byGain).findIndex(c => c === echo)).toBeGreaterThan(spells.filter(c => !c.doubt).length - 1);
  echo.put(b);
  expect(b.spells).toHaveLength(chain.spells.length + 1);
});

test('a spell without a cooldown is doubtful, unless the engine knows how it works', () => {
  expect(spellDoubt(spell('Echoing Blood Strikes'))?.title).toBe('DPS is probably too high.');
  expect(spellDoubt(spell('Greater Lightning Beam'))).toBeUndefined();
  expect(spellDoubt(spell('Blood Needles', 'Iron'))).toBeUndefined();
});

test('every spell and passive is a choice, and those in the build are not offered again', () => {
  expect(spells).toHaveLength(847);
  expect(passives).toHaveLength(677);
  expect(spells.filter(c => c.worn).map(c => c.name).sort()).toEqual(['Blood Needles', 'Blood Rush', 'Blood Slash', 'Blood Step', 'Devour']);
  expect(swapsFor(passives).map(c => c.name)).not.toContain('Lone Alpha');
});

test('the best passives leave out what cannot be taken with the others', () => {
  const list = swapsFor(passives);
  expect(round(list).slice(0, 4)).toEqual(['Vampiric Oath 296', 'Sundering Critical 115', 'Last-Swing Law 62', 'Applied Force 44']);
  expect(list.find(c => c.name === 'Steady Reprisal')!.doubt).toMatchObject({mark: 'Conflict', title: 'Cannot be taken with Reckless Assault.'});
});

test('adding a spell gives it its highest level, and a passive its first option', () => {
  const b = structuredClone(chain);
  spells.find(c => c.name === 'Solar Chorus')!.put(b);
  passives.find(c => c.name === 'Applied Force')!.put(b);
  expect(b.spells.at(-1)).toEqual({id: 'gtbcs_geomancy_plus:solar_chorus', level: 3, hits: 1});
  expect(b.passives.at(-1)).toEqual({code: 'mining_force__endpoint__applied_force', choice: 0});
  takeOut(b, 'spells', 'irons_spellbooks:devour');
  takeOut(b, 'passives', 'VK01');
  expect(b.spells.map(s => s.id)).not.toContain('irons_spellbooks:devour');
  expect(b.passives.map(p => p.code)).toEqual(['CBK01', 'VK03', 'mining_force__endpoint__applied_force']);
});

test('the numbers of a spell are for the level it comes in', () => {
  expect(manaAt(spell('Blood Slash', 'Iron'), 5)).toBe(45);
  expect(factsOf(spells.find(c => c.name === 'Summon Mini-Plaguebringer')!).stats).toEqual([['8', 'levels'], ['180s', 'cooldown'], ['175', 'mana at level 8'], ['', 'Charged']]);
  expect(factsOf(spells.find(c => c.name === 'Echoing Blood Strikes')!).stats, 'what is not known is left out').toEqual([['5', 'levels']]);
});

test('the text of a passive reads as sentences, and names its options', () => {
  expect(passiveText(catalog.passives.find(n => n.code === 'CBK01')!)).toBe('60% more melee and non-spell projectile damage. 60% more Spell Power. 30% more max HP. 0 Beastmaster Slots and 0 Dominated Pets.');
  expect(passiveText({text: '15% increased Maximum Health ♡.'} as PassiveNode)).toBe('15% increased Maximum Health.');
  expect(factsOf(passives.find(c => c.name === 'Applied Force')!).text).toBe('Improves Attack Damage, Mining Speed. Pick one: 10% Attack Damage or 15% Mining Speed. The change in DPS is for the first.');
  expect(factsOf(passives.find(c => c.id === 'BN38')!).text).toBe('Improves Spirit. Gives +10 Spirit Capacity.');
});

test('spells and passives can be searched by what they do', () => {
  expect(findIn(swapsFor(passives), 'sundered for', false).map(c => c.name)).toContain('Sundering Critical');
  expect(findIn(swapsFor(spells), 'plaguebringers, which', false).map(c => c.name)).toEqual(['Summon Mini-Plaguebringer']);
  expect(findIn(swapsFor(spells), 'blood', true).every(c => !c.doubt)).toBe(true);
});

test('each thing to fix leads to where it is fixed', () => {
  const at = (n: number, change = (_: typeof chain) => {}) => {
    const b = readyBuild(n);
    change(b);
    return evaluate(b).warnings.map(w => ({w: `${w.place}: ${w.text}`, ...fixFor(b, w, catalog.default_slots)}));
  };
  expect(at(0)).toMatchObject([{to: '/build/gear?slot=charm-2'}, {to: '/build/gear?slot=spellstone'}]);
  const more = at(0, b => {
    delete b.classes[0]!.skills['Laceration'];
    b.classes.push({id: 'monk', skills: {}, picks: [], mastery: []}, {id: 'monk', skills: {}, picks: [], mastery: []});
    b.passives.push({code: 'VN05', choice: 0});
    b.spells[0]!.level = 9;
    b.armor[1].gems.push(...Array.from({length: 7}, () => ({id: b.armor[0].gems[0]!.id, rarity: 'mythic'})));
  });
  const to = (text: RegExp) => more.find(m => text.test(m.w));
  expect(to(/is in the build twice/)).toMatchObject({to: '/build/class', at: 3});
  expect(to(/cannot be taken together/)).toMatchObject({to: '/build/passives'});
  expect(to(/only goes up to level/)).toMatchObject({to: '/build/spells'});
  expect(to(/Chestplate.*gems/)).toMatchObject({to: '/build/gear?slot=chestplate'});
  expect(at(56).find(m => /pick Odin or Heimdall/.test(m.w))).toMatchObject({to: '/build/skills', at: expect.any(Number)});
});

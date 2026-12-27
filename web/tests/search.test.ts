import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {Files} from '../src/data/load';
import {matcher} from '../src/search/match';

const rows: Files['search'] = JSON.parse(readFileSync(new URL('../public/data/search.json', import.meta.url), 'utf8'));
const all = {hideGuideBuilds: false, hideGuidePages: false}, match = matcher(rows, all);
const names = (query: string, type?: string) => match(query).filter(hit => !type || hit.type === type).map(hit => hit.name);

test('the whole name comes first, then the start of a name, then the start of a word, then the rest', () => {
  const [first, second] = match('reap');
  expect(first).toMatchObject({type: 'skills', name: 'Reap', sub: 'Bloodripper skill'});
  expect(second).toMatchObject({type: 'classes', name: 'Reaper'});
  const order = names('reap');
  expect(order.indexOf('Reaper')).toBeLessThan(order.indexOf('Crimson Reaper'));
  expect(order.indexOf('Crimson Reaper'), 'a match in the line below the name comes last').toBeLessThan(order.indexOf('Firestorm'));
});

test('the order within a group is the one in the picture', () => {
  expect(names('blood', 'spells').slice(0, 4)).toEqual(['Blood Cut', 'Blood Orb', 'Blood Ray', 'Bloodmark']);
  expect(names('blood', 'items').slice(0, 4)).toEqual(['Bloodwake', 'Blood Echo', 'Bow of Blood', 'Rivers of Blood']);
  expect(names('blood', 'classes')).toEqual(['Bloodripper', 'Vampire', 'Berserker']);
});

test('accents, capitals and apostrophes do not matter', () => {
  expect(names('jormungandr').some(name => name.includes('Jörmungandr'))).toBe(true);
  for (const text of ['dead mans dance', "Dead Man's Dance", 'DEAD MAN’S  DANCE ']) expect(names(text)[0]).toBe("Dead Man's Dance");
  expect(names('hunters focus')[0]).toBe('Hunter’s Focus');
});

test('every word has to match, in the name or below it', () => {
  expect(match('fire spell').length).toBeGreaterThan(5);
  expect(match('fire spell').every(hit => /fire/i.test(hit.name + hit.sub))).toBe(true);
  expect(match('blood xyzzy')).toEqual([]);
});

test('an empty question finds nothing', () => {
  for (const text of ['', '   ', '\n', "'"]) expect(match(text)).toEqual([]);
});

test('"paladin" gives gear, but no class, skill, passive or build', () => {
  expect(names('paladin', 'items')).toContain('Paladin Helmet');
  expect(match('paladin').filter(hit => ['classes', 'skills', 'builds'].includes(hit.type))).toEqual([]);
});

test('each kind leads to its page', () => {
  const to = (query: string, type: string) => match(query).find(hit => hit.type === type)?.to;
  expect(to('Enigma', 'items')).toMatch(/^\/database\/items\?item=\w+%3Aenigma/);
  expect(to('Reap', 'skills')).toBe('/database/skills?item=bloodripper%7CReap');
  expect(to('Bloodripper', 'classes')).toBe('/classes/bloodripper');
  expect(to('Execution chain', 'builds')).toBe('/builds/execution-chain');
  expect(to('gamerule keepInventory', 'commands')).toBe('/commands?q=%2Fgamerule+keepInventory+true');
  expect(to('Absorption', 'terms')).toBe('/glossary?q=Absorption');
  expect(to('Seven Curses', 'guides')).toBe('/guides/seven-curses');
  for (const type of ['spells', 'passives', 'gems', 'affixes', 'enchantments', 'materials'] as const) {
    const [name, , , key] = rows[type][0]!;
    expect(match(name).find(hit => hit.type === type && hit.to === `/database/${type}?${new URLSearchParams({item: key})}`)).toBeTruthy();
  }
});

test('what the settings hide is not found', () => {
  const guides = rows.builds.filter(row => row[4]), one = guides[0]!;
  expect(guides).toHaveLength(11);
  const found = (settings: object | null, name: string) => matcher(rows, settings)(name).some(hit => hit.name === name);
  expect(found(all, one[0])).toBe(true);
  expect(found({...all, hideGuideBuilds: true}, one[0])).toBe(false);
  expect(found({...all, hideGuideBuilds: [one[4]]}, one[0])).toBe(false);
  expect(found({...all, hideGuideBuilds: [one[4]]}, guides.at(-1)![0])).toBe(true);
  expect(found({...all, hideGuideBuilds: true}, 'Execution chain')).toBe(true);
  expect(found(all, 'Max damage')).toBe(true);
  expect(found({...all, hideGuidePages: true}, 'Max damage')).toBe(false);
  expect(found({...all, hideGuidePages: true}, 'Seven Curses')).toBe(true);
  expect(found(null, one[0]), 'settings that cannot be read hide them too').toBe(false);
  expect(found(null, 'Max damage')).toBe(false);
});

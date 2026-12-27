import {expect, test} from 'vitest';
import {costRows, damageOf, lifeRows, SECTIONS, statRows, weaponRows} from '../src/pages/Builder/results';
import {shareOf} from '../src/ui/number';
import {catalog, evaluate, readyBuild} from './engine/real';

const build = readyBuild(0), was = evaluate(build), gauntlet = catalog.items.find(i => i.name === 'Elemental Gauntlet')!;
const tried = structuredClone(build);
tried.curios.find(c => c.slot === 'hands')!.gear.item = gauntlet.id;
const now = evaluate(tried);

test('ratings come in halves', () => {
  expect(was.analysis.ratings.map(r => r.score * 2 % 1)).toEqual(was.analysis.ratings.map(() => 0));
});

test('the damage is listed from most to least, without what adds nothing', () => {
  const list = damageOf(was);
  expect(list.map(p => [p.name, p.now, shareOf(p.share)])).toEqual([['Diamond War Sickle', '705', '92%'], ['Harvest', '35', '5%'], ['Blood Needles', '19', '2%'], ['Blood Slash', '3.1', 'Under 1%'], ['Devour', '1.7', 'Under 1%']]);
  expect(list.every(p => p.was === undefined)).toBe(true);
});

test('with a trial each number that changes shows both, and the others only once', () => {
  expect(damageOf(now, was).find(p => p.name === 'Diamond War Sickle')).toMatchObject({was: '705', now: '1,063', better: true});
  expect(damageOf(now, was).find(p => p.name === 'Blood Needles')?.was).toBeUndefined();
  expect(weaponRows(now, was)).toEqual([
    {name: 'Damage per hit', was: '140', now: '196', better: true}, {name: 'Hits per second', was: '5', now: '5.36', better: true},
    {name: 'Critical chance', was: '5%', now: expect.stringMatching(/^[56](\.\d)?%$/), better: true}, {name: 'Critical damage', now: '160%'},
  ]);
  expect(weaponRows(was, now)[0]).toMatchObject({better: false});
});

test('what keeps the player alive', () => {
  expect(lifeRows(was).map(r => [r.name, r.now])).toEqual([['Health', '32.5'], ['Armor', '13'], ['Dodge', '33%'], ['Healing', 'Life steal 6%']]);
});

test('every stat is there, also one that the trial takes away', () => {
  expect(statRows(was)).toHaveLength(was.report.stats.length);
  const lost = {...now, report: {...now.report, stats: now.report.stats.slice(1)}}, gone = statRows(lost, was).find(s => s.name === was.report.stats[0]!.name);
  expect(gone).toMatchObject({was: was.report.stats[0]!.text, now: 'none', better: false});
});

test('the cost has a row for each number, and more is never called better', () => {
  expect(costRows(was).map(r => r.now)).toEqual(['131', '126', '5', '1', '30']);
  expect(costRows({...was, cost: {...was.cost, total: 140}}, was)[0]).toEqual({name: 'Class points', was: '131', now: '140', better: undefined});
});

test('the long lists start closed', () => {
  expect(SECTIONS.filter(s => 'shut' in s).map(s => s.name)).toEqual(['How often things happen', 'Average stacks', 'Skills that feed each other', 'All stats', 'How to count', 'What is not counted']);
  expect(SECTIONS).toHaveLength(16);
});

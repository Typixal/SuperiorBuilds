import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {Files} from '../src/data/load';
import {fromBuild, sift} from '../src/pages/Commands/commands';

const read = <N extends keyof Files>(name: N): Files[N] => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const builds = read('builds'), classes = read('classes'), {skills, groups} = read('commands');
const of = (slug: string) => fromBuild(builds.find(b => b.slug === slug)!, classes, skills);
const count = (list: {commands: unknown[]}[]) => list.reduce((sum, g) => sum + g.commands.length, 0);

test('the commands for "Execution chain" are 93 and start with the points', () => {
  const {groups, missing} = of('execution-chain');
  expect(count(groups)).toBe(93);
  expect(groups.map(g => [g.title, g.commands.length])).toEqual([['Get the points', 3], ['Bloodripper skills', 39], ['Berserker skills', 23], ['Gear', 17], ['Gems', 6], ['Spells', 5]]);
  expect(groups[0]!.commands.map(c => c.command)).toEqual(['/superior_skills pst points add @s superior_skills:generic 500', '/superior_skills pst points add @s superior_skills:passive 1000', '/superior_difficulty power set 10']);
  expect(missing).toEqual([]);
});

test('skills are learned rank by rank after their class is unlocked, with the IDs of the pack', () => {
  const [, first, second] = of('execution-chain').groups;
  expect(first!.commands.slice(0, 3)).toEqual([
    {command: '/superior_skills pst learn @s superior_skills:unlock_bloodripper1', text: 'Unlock Bloodripper'},
    {command: '/superior_skills pst learn @s superior_skills:ripping_flesh1', text: 'Ripping Flesh, rank 1'},
    {command: '/superior_skills pst learn @s superior_skills:ripping_flesh2', text: 'Ripping Flesh, rank 2'},
  ]);
  expect(second!.commands[1]).toEqual({command: '/superior_skills pst learn @s superior_skills:jormungandr1', text: 'Jörmungandr, rank 1'});
});

test('gear made of parts is built on the workbench, and a gem that is needed often stands there once', () => {
  const list = of('execution-chain').groups, gear = list.find(g => g.title === 'Gear')!.commands, gems = list.find(g => g.title === 'Gems')!.commands;
  expect(gear[0]).toEqual({command: '/give @s armory_rpgs:deathmantle_armor_head', text: 'Helmet: Deathmantle Hood'});
  expect(gear.at(-1)).toEqual({command: '/give @s miapi:modular_work_bench', text: 'Build Diamond War Sickle on this'});
  expect(gems.find(g => g.command === '/apoth gem fromPreset apotheosis:core/warlord')!.text).toMatch(/^Gem of the Warlord, needed \d+ times$/);
  expect(gems.find(g => g.command === '/apoth gem fromPreset apotheosis:core/ballast')!.text).toBe('Ballast Gem');
  expect(list.at(-1)!.commands[0]).toEqual({command: '/createScroll irons_spellbooks:blood_slash 5', text: 'Blood Slash, level 5'});
});

test('a class without skill IDs gets a note instead of made-up commands', () => {
  const build = builds.find(b => b.classes.includes('reaper'))!, {groups, missing} = fromBuild(build, classes, skills);
  expect(missing).toContain('Reaper');
  expect(groups.map(g => g.title)).not.toContain('Reaper skills');
  expect(JSON.stringify(groups)).not.toContain('unlock_reaper');
});

test('a build with nothing in it only gets the points', () => {
  const empty = {...builds[0]!, classes: [], skills: [], gear: [], spells: []};
  expect(fromBuild(empty, classes, skills).groups.map(g => g.title)).toEqual(['Get the points']);
});

test('no ready build gets a command with a hole in it', () => {
  const all = builds.flatMap(b => fromBuild(b, classes, skills).groups.flatMap(g => g.commands.map(c => c.command)));
  expect(all.filter(c => !/^\/\S/.test(c) || /undefined|null|NaN|\s$|\s\s/.test(c))).toEqual([]);
});

test('the search takes every word, in the command, its text or the title of its group', () => {
  const found = (q: string) => sift(groups, q).map(g => [g.title, g.commands.length]);
  expect(found('gamerule keepinventory')).toEqual([['Do this first', 1]]);
  expect(found('/gamerule keepInventory true')).toEqual([['Do this first', 1]]);
  expect(count(sift(groups, 'measure damage'))).toBeGreaterThanOrEqual(6);
  expect(found('zzz')).toEqual([]);
  expect(sift(groups, '  ')).toEqual(groups);
});

test('the search also finds rows of the tables', () => {
  const [found, ...rest] = sift(groups, 'rat_baron');
  expect(rest).toEqual([]);
  expect(found).toMatchObject({title: 'Bosses and difficulty', commands: [], table: {rows: [['1', expect.stringContaining('rats:rat_baron')]]}});
});

test('points and skill nodes are changed with /superior_skills pst', () => {
  const shown = [...groups, ...of('execution-chain').groups].flatMap(g => g.commands.map(c => c.command)).filter(c => c.startsWith('/superior_skills'));
  expect(shown.length).toBeGreaterThan(60);
  expect(shown.filter(c => !/^\/superior_skills (pst (points (add|get|set)|learn|remove|resettree) @s |debug )/.test(c))).toEqual([]);
});

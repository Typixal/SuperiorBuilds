// The lists that `npm run data` writes. If one of these fails after a change to the engine or the content, run that first.
import {readFileSync, readdirSync} from 'node:fs';
import {expect, test, vi} from 'vitest';
import type {Files} from '../src/data/load';
import {call} from '../src/engine/engine.js';

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const read = <N extends keyof Files>(name: N): Files[N] => JSON.parse(readFileSync(at(`public/data/${name}.json`), 'utf8'));
const engine = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(at('public/engine.wasm'))), {}).exports;
const ask = (method: string, path: string, body?: object) => JSON.parse(call(engine, method, `/api/builder/${path}`, body && JSON.stringify(body)).text);
const count = (list: string[]) => Object.fromEntries([...new Set(list)].map(x => [x, list.filter(y => y === x).length]));

test('there are 65 ready builds, each with its own address', () => {
  const builds = read('builds');
  expect(builds).toHaveLength(65);
  expect(new Set(builds.map(b => b.slug)).size).toBe(65);
  expect(builds.every(b => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(b.slug))).toBe(true);
  expect(count(builds.map(b => b.kind))).toEqual({pair: 5, class: 24, mechanic: 25, guide: 11});
  expect(builds.filter(b => b.kind === 'guide').every(b => b.guide)).toBe(true);
});

test('a ready build has everything its page shows', () => {
  const build = read('builds').find(b => b.slug === 'execution-chain')!;
  expect(build).toMatchObject({
    n: 0, name: 'Execution chain', kind: 'pair', classes: ['bloodripper', 'berserker'], dps: 764,
    cost: {points: 131, passives: 30, power: 1}, parts: [{name: 'Diamond War Sickle', share: expect.closeTo(0.923, 3)}, {name: 'Harvest'}, {}, {}],
  });
  expect(build.why).toHaveLength(3);
  expect(build.ratings.map(r => [r.name, r.score])).toEqual([['Damage', 5], ['Toughness', 2.5], ['Healing', 5], ['Mobility', 2.5], ['Range', 1.5], ['Control', 2]]);
  expect(build.gear).toHaveLength(17);
  expect(build.gear[0]).toMatchObject({slot: 'Weapon', name: 'Diamond War Sickle', id: null, icon: expect.any(Number), gems: [{name: 'Ballast Gem'}, {name: "Brawler's Gem"}, {name: 'Gem of the Ravenous Blood Lord'}]});
  expect(build.gear[1]).toMatchObject({slot: 'Helmet', name: 'Deathmantle Hood', id: 'armory_rpgs:deathmantle_armor_head'});
  expect(build.skills.map(s => [s.class, s.list.length])).toEqual([['bloodripper', 14], ['berserker', expect.any(Number)]]);
  expect(build.spells).toHaveLength(5);
});

test('class builds do not repeat the class in their name', () => {
  expect(read('builds').filter(b => b.kind === 'class').map(b => b.name)).toContain('Invisible fire monk');
});

test('the damage of every ready build is the one the engine gives now', () => {
  for (const b of read('builds')) expect([b.slug, b.dps]).toEqual([b.slug, Math.round(ask('POST', 'evaluate', ask('GET', `combos/${b.n}`)).report.dps)]);
});

test('24 classes with 334 skills, each at five ranks', () => {
  const {classes, average} = read('class-numbers'), all = Object.values(classes);
  expect(all).toHaveLength(24);
  expect(average).toHaveLength(6);
  expect(all.flatMap(c => Object.values(c.skills))).toHaveLength(334);
  expect(all.flatMap(c => Object.values(c.skills).flatMap(s => s.values)).every(v => v.ranks.length === 5)).toBe(true);
  expect(classes['bloodripper']).toMatchObject({dps: 779, place: 2});
  expect(all.map(c => c.place).sort((a, b) => a - b)).toEqual(all.map((_, i) => i + 1));
  expect(classes['bloodripper']!.skills['Ripping Flesh']!.values.some(v => v.ranks[0] === '5%' && v.ranks[4] === '25%')).toBe(true);
});

test('the numbers of a class have all that its page shows without the catalog of the engine', () => {
  const {classes} = read('class-numbers'), builds = read('builds'), rip = classes['bloodripper']!;
  expect(rip.skills['Ripping Flesh']).toMatchObject({kind: 'Passive', requires: '', icon: expect.any(Number)});
  expect(rip.skills['To the Bone']).toMatchObject({kind: 'Passive', requires: 'Ripping Flesh'});
  expect(rip.ratings[0]).toEqual({name: 'Damage', score: 5, why: '779 DPS on a training dummy'});
  expect(rip.mastery[0]).toEqual([{name: 'Sweeping Harvest', text: 'Harvest reaches 25% farther.'}, {name: 'Quick Sweep', text: 'Harvest completes its sweep 25% sooner.'}]);
  expect(rip.pairs.map(([id]) => id)).toEqual(['vampire', 'plague_doctor', 'conjurer']);
  for (const [id, c] of Object.entries(classes)) {
    expect([id, c.mastery.map(pair => pair.length)]).toEqual([id, [2, 2, 2, 2, 2]]);
    expect([id, c.pairs.filter(([other, why]) => !classes[other] || !why)]).toEqual([id, []]);
    expect([id, Object.values(c.skills).filter(s => !s.kind || s.requires && !c.skills[s.requires])]).toEqual([id, []]);
    const own = builds.find(b => b.slug === read('classes').find(card => card.id === id)!.build)!;
    expect([id, c.ready]).toEqual([id, {name: own.name, dps: own.dps, points: own.cost.points, classes: own.classes}]);
  }
});

test('the short list of classes has what a card shows', () => {
  const classes = read('classes');
  expect(classes).toHaveLength(24);
  expect(classes.every(c => /^#[0-9A-F]{6}$/i.test(c.color) && c.icons.length === 3 && c.tags.length > 0)).toBe(true);
  const slugs = new Set(read('builds').map(b => b.slug));
  expect(classes.every(c => slugs.has(c.build))).toBe(true);
});

test('the Paladin class is in no list', () => {
  for (const file of readdirSync(at('public/data/'))) expect([file, /"paladin"|[|]?paladin[|]/i.test(readFileSync(at(`public/data/${file}`), 'utf8'))]).toEqual([file, false]);
});

test('68 commands in 10 groups, and one group to avoid', () => {
  const {groups, avoid} = read('commands');
  expect(groups).toHaveLength(10);
  expect(groups.flatMap(g => g.commands)).toHaveLength(68);
  expect(groups[0]!.commands[0]).toEqual({command: '/gamerule keepInventory true', text: 'Dying costs you nothing.'});
  expect(groups.flatMap(g => g.commands).filter(c => c.careful)).toHaveLength(4);
  expect(avoid.title).toBe('Commands to avoid');
  expect(avoid.items).toHaveLength(2);
});

test('the commands keep every word of their page', () => {
  const words = (text: string) => text.replace(/[`\s]+/g, ' ').trim();
  const page = readFileSync(at('../content/pages/commands.html'), 'utf8').replace(/[\s\S]*?<\/h1>/, '').replace(/<nav>[\s\S]*?<\/nav>|<script>[\s\S]*|<button[^>]*>.*?<\/button>/g, '');
  const plain = page.replace(/<[^>]+>/g, '\n').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').split('\n').map(words).filter(Boolean);
  const all: string[] = [];
  JSON.stringify(read('commands'), (_, v) => (typeof v === 'string' && all.push(words(v)), v));
  const have = all.join('\n');
  expect(plain.filter(line => !have.includes(line))).toEqual([]);
});

test('skill IDs by name for the 20 classes that have them', () => {
  const {skills} = read('commands'), {classes} = read('class-numbers');
  expect(Object.keys(skills)).toHaveLength(20);
  expect(skills['soulbinder']).toBeUndefined();
  expect(skills['berserker']!['Jörmungandr']).toBe('jormungandr');
  expect(skills['battlemage']!['Battlefever']).toBe('battle_fever');
  for (const [id, list] of Object.entries(skills)) {
    expect([id, Object.keys(classes[id]!.skills).filter(name => !list[name])]).toEqual([id, []]);
    expect(new Set(Object.values(list)).size).toBe(Object.keys(list).length);
  }
});

test('228 terms', () => {
  expect(read('terms')).toHaveLength(228);
  expect(read('terms')[0]).toEqual({name: 'Absorption', type: 'Effect', text: 'Unused absorption hearts expire when the effect ends.'});
});

test('what is used leads to ready builds that exist', () => {
  const usage = read('usage'), slugs = new Set(read('builds').map(b => b.slug));
  expect(usage.items['armory_rpgs:deathmantle_armor_head']).toContain('execution-chain');
  expect(usage.skills['bloodripper|Reap']).toContain('execution-chain');
  expect(Object.values(usage).flatMap(type => Object.values(type)).flat().every(slug => slugs.has(slug))).toBe(true);
});

test('search has every kind of thing', () => {
  const search = read('search');
  expect(Object.fromEntries(Object.entries(search).map(([type, rows]) => [type, rows.length]))).toEqual({
    items: 1960, spells: 847, skills: 334, passives: 677, classes: 24, builds: 65, gems: 73, affixes: 100, enchantments: 224, materials: 330, commands: 68, terms: 228,
  });
  expect(search.builds[0]).toEqual(['Execution chain', 'Bloodripper and Berserker, 764 DPS', expect.any(Number), 'execution-chain']);
  expect(search.skills.find(s => s[0] === 'Blood Bath')).toEqual(['Blood Bath', 'Vampire skill', expect.any(Number), 'vampire|Blood Bath']);
  expect(Object.values(search).flat().every(([name, sub]) => name && sub)).toBe(true);
});

test('a list is fetched once, and again after a failure', async () => {
  const fetched = vi.fn().mockResolvedValueOnce({ok: false, status: 503}).mockResolvedValue({ok: true, json: async () => []});
  vi.stubGlobal('fetch', fetched);
  const {load} = await import('../src/data/load');
  await expect(load('terms')).rejects.toThrow('This list could not be loaded (503). Check your connection and try again.');
  expect(await load('terms')).toBe(await load('terms'));
  expect(fetched).toHaveBeenCalledTimes(2);
  expect(fetched).toHaveBeenCalledWith('/data/terms.json');
  vi.unstubAllGlobals();
});

test('the line below a search result starts with a capital, also for a spell without a school', () => {
  const subs = Object.entries(read('search')).filter(([type]) => type !== 'commands').flatMap(([, rows]) => rows.map(([, sub]) => sub));
  expect(subs.filter(sub => !/^[\p{Lu}\d]/u.test(sub))).toEqual([]);
});

test('a class card has the kind of its weapon and its starter build', () => {
  const classes = read('classes');
  expect(count(classes.map(c => c.weaponKind))).toEqual({
    Swords: 5, 'Daggers and sickles': 3, Polearms: 4, 'Axes and hammers': 1, 'Fist weapons': 3, 'Bows and crossbows': 2, Guns: 3, 'Thrown weapons': 2, 'Whips and hooks': 1,
  });
  expect(classes.find(c => c.id === 'bloodripper')!.starter).toEqual({name: 'Bleed and execute', why: expect.stringMatching(/^Crimson Covenant doubles .* chains it\.$/)});
});

test('the start list has eight weapons with pictures and the numbers of the database', () => {
  const {weapons, counts} = read('start');
  expect(weapons.map(w => w.name)).toEqual(['Enigma', 'Masamune', 'Mjolnir', 'Runic Greataxe', 'Tri-Bow', 'Magiscythe', 'Hearthflame', 'Soulkeeper']);
  expect(weapons.every(w => Number.isInteger(w.icon) && /^#[0-9A-F]{6}$/i.test(w.color))).toBe(true);
  expect(counts).toEqual({items: 1960, spells: 847, passives: 677, skills: 334, gems: 73, affixes: 100, enchantments: 224, materials: 330, multipliers: 91, beams: 12});
});
test('the start list has pictures for the kinds of the database that have some', () => {
  const {pictures} = read('start');
  expect(Object.keys(pictures)).toEqual(['items', 'spells', 'passives', 'skills', 'materials', 'multipliers', 'beams']);
  expect(Object.values(pictures).every(Number.isInteger)).toBe(true);
});

test('the rules behind the damage are listed as the pack writes them', () => {
  const {multipliers} = read('tables');
  expect(multipliers).toHaveLength(91);
  expect(count(multipliers.map(m => m.group))).toEqual({'Passive tree': 23, 'Class skill': 45, 'Weapon mastery': 23});
  expect(count(multipliers.map(m => m.kind))).toMatchObject({'More damage': expect.any(Number), 'Multiply damage': expect.any(Number), 'Increase damage': expect.any(Number)});
  expect(multipliers.find(m => m.name === 'Vampiric Oath')).toEqual({name: 'Vampiric Oath', group: 'Passive tree', kind: 'More damage', rule: '{more_damage:$melee_more,tag:{tags:[method:melee,domain:melee],match:any}}'});
});
test('each of the 12 Greater Beams is a spell of the pack, with what it does on hit', () => {
  const {beams} = read('tables'), spells = new Set(ask('GET', 'catalog').spells.map((s: {id: string}) => s.id));
  expect(beams).toHaveLength(12);
  expect(beams.filter(b => !spells.has(b.id) || !b.effect)).toEqual([]);
  expect(beams.find(b => b.id === 'superior_lib:greater_fire_beam')).toEqual({id: 'superior_lib:greater_fire_beam', effect: 'Smoldering'});
});

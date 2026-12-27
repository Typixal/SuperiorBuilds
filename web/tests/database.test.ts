import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';
import type {EntryType, Files} from '../src/data/load';
import {columnsFor, entriesOf, sift, TYPES, type Entry} from '../src/pages/Database/entries';
import {rankingsOf, worthOf} from '../src/pages/Database/worth';
import {slotsOf} from '../src/pages/Builder/slots';
import type {Build, Catalog} from '../src/engine/types';
import {catalog as whole, rank, readyBuild, summaries} from './engine/real';

const read = <N extends keyof Files>(name: N): Files[N] => JSON.parse(readFileSync(new URL(`../public/data/${name}.json`, import.meta.url), 'utf8'));
const tables = read('tables'), {counts} = read('start'), usage = read('usage');
// As the site gets it, without the hidden class.
const catalog: Catalog = {...whole, classes: whole.classes.filter(c => c.id !== 'paladin')};
const all = Object.fromEntries(Object.keys(TYPES).map(type => [type, entriesOf(type as EntryType, catalog, tables)])) as Record<EntryType, Entry[]>;
const one = (type: EntryType, name: string) => all[type].find(e => e.name === name)!;
const none = {q: '', group: '', sort: ''};

const chain = readyBuild(0), known = new Map<string, Record<string, number>>();
/** Works out what `useGains` would. */
function gainsOf(type: EntryType, build: Build) {
  return rankingsOf(type, catalog, build).map(r => {
    const key = `${build.id}${build.name}${JSON.stringify(r)}`;
    if (!known.has(key)) {
      if ('id' in r) { const made = r.builds(build), [now, ...rows] = summaries([build, ...Object.values(made)]); known.set(key, Object.fromEntries(Object.keys(made).map((id, n) => [id, rows[n]! - now!]))); }
      else known.set(key, rank(build, r));
    }
    return known.get(key)!;
  });
}
const worth = (type: EntryType, build = chain) => worthOf(type, catalog, build, gainsOf(type, build));

test('each kind lists everything there is of it, with addresses of their own', () => {
  for (const [type, list] of Object.entries(all)) {
    expect(list, type).toHaveLength(counts[type as EntryType]);
    expect(new Set(list.map(e => e.id)).size, type).toBe(list.length);
    expect(list.filter(e => !e.name || !e.sub || !e.groups.length), type).toEqual([]);
  }
  expect(Object.values(TYPES).map(t => t.name)).toEqual(['Items', 'Spells', 'Passives', 'Skills', 'Gems', 'Affixes', 'Enchants', 'Materials', 'Damage multipliers', 'Greater Beams']);
});
test('what the ready builds use is in the lists', () => {
  for (const [type, used] of Object.entries(usage)) {
    const ids = new Set(all[type as EntryType].map(e => e.id));
    expect(Object.keys(used).filter(id => !ids.has(id)), type).toEqual([]);
  }
});

test('an entry has its numbers, its text and where it comes from', () => {
  expect(one('items', 'Aethersent Hood')).toMatchObject({sub: 'Helmet, EternalStarlight', groups: ['Helmet'], facts: [['Armor', '3']], lists: [{lines: ['+25% Meteor counterattack chance']}, {title: 'How to get it', lines: ['Crafting']}]});
  expect(one('items', 'Rage of Stars').facts).toEqual([['Damage', '5'], ['Speed', '1.6']]);
  expect(one('spells', 'Blood Slash')).toMatchObject({sub: "Blood spell, Iron's Spells 'n Spellbooks", facts: [['Cooldown', '10s'], ['Mana at max level', '45'], ['Max level', '5'], ['Cast', 'Instant']]});
  expect(one('passives', 'Vampiric Oath')).toMatchObject({sub: 'Vanguard keystone', facts: [['Points', '10'], ['Type', 'Keystone']]});
  expect(one('enchantments', 'Astral Transferring')).toMatchObject({sub: "Alex's Caves", facts: [['Max level', '1']]});
  expect(one('materials', 'Charged Auric Ingot')).toMatchObject({sub: 'Metal', facts: [['Hardness', '24'], ['Density', '11'], ['Flexibility', '18']]});
});
test('a chest is named once for all the chests an item can lie in', () => {
  const lines = all.items.flatMap(e => e.lists.filter(l => l.title === 'How to get it').flatMap(l => l.lines));
  expect(lines.some(l => /^Found in chests: .+, /.test(l))).toBe(true);
  expect(all.items.filter(e => e.lists.some(l => l.lines.filter(x => x.startsWith('Found in chests')).length > 1))).toEqual([]);
});
test('a skill has its text, all five ranks and what it unlocks', () => {
  const boa = one('skills', 'Boa');
  expect(boa).toMatchObject({id: 'kensei|Boa', sub: 'Kensei skill', groups: ['Kensei'], facts: [['Type', 'Passive'], ['Needs', 'Viper']]});
  expect(boa.lists.map(l => [l.title, l.lines.length])).toEqual([['At each rank', 5], ['Extras', 2]]);
  expect(boa.lists[0]!.lines[0]).toBe('1: Activation chance 2%; Range 3 blocks; Targets 1; Copied duration 50% of remaining duration');
  expect(boa.lists[1]!.lines[0]).toMatch(/^Divine Constriction, from rank 3: Activation chance is multiplied/);
});
test('what grows with the rank inside an extra is written out', () => {
  const [extra] = one('skills', 'Callandor').lists.find(l => l.title === 'Extras')!.lines;
  expect(extra).toMatch(/^Overflowing Conduit, from rank 3: .* 100% of maximum Mana\. Rank 4: Mana threshold 75%\. Rank 5: Mana threshold 50%$/);
  expect(all.skills.flatMap(e => e.lists.flatMap(l => l.lines)).filter(l => /\br[1-5]:/.test(l))).toEqual([]);
});
test('a gem says what it does at mythic, and an affix what it adds at every rarity', () => {
  const ballast = one('gems', 'Ballast Gem'), fortunate = one('affixes', 'Fortunate');
  expect(ballast.lists[0]).toEqual({title: 'At mythic', lines: ['Light weapon: +7 Attack damage', 'Heavy weapon: +9 Attack damage', 'Core armor: +50% Knockback resistance']});
  expect(ballast.lists[1]).toMatchObject({title: 'At every rarity', fold: true});
  expect(ballast.lists[1]!.lines[0]).toBe('Common: Light weapon: +1 Attack damage. Heavy weapon: +2 Attack damage. Core armor: +10% Knockback resistance');
  expect(ballast.groups).toContain('Heavy weapon');
  expect(fortunate.lists).toEqual([{title: 'At every rarity', lines: ['Rare: +0.5 to +1.5 Luck', 'Epic: +0.5 to +2 Luck', 'Mythic: +1 to +3 Luck', 'Ancient: +2 to +5 Luck']}]);
  expect(fortunate.groups).toEqual(['Helmet', 'Chestplate', 'Leggings', 'Boots']);
  expect(one('affixes', 'Accelerating').note, 'a roll that is always the same').toBe('+1 Accelerating');
  // Some gems only do what the engine has no numbers for.
  expect(one('gems', 'Endersurge Gem')).toMatchObject({lists: [], text: ['The pack data has no numbers for what this gem does.']});
});
test('rules keep the words of the pack, and a beam is its spell', () => {
  expect(one('multipliers', 'Vampiric Oath')).toMatchObject({sub: 'Passive tree, More damage', groups: ['Passive tree', 'More damage'], code: '{more_damage:$melee_more,tag:{tags:[method:melee,domain:melee],match:any}}'});
  expect(one('multipliers', 'Vampiric Oath').icon).toBe(one('passives', 'Vampiric Oath').icon);
  expect(one('beams', 'Greater Fire Beam')).toMatchObject({id: 'superior_lib:greater_fire_beam', facts: [['Effect on hit', 'Smoldering'], ['Max level', '5']], groups: ['Fire']});
});

test('search, group and sorting', () => {
  const names = (type: EntryType, f: Partial<typeof none>, w = new Map()) => sift(type, all[type], {...none, ...f}, w, usage[type as keyof typeof usage] ?? {}).map(e => e.name);
  expect(names('gems', {}).slice(0, 2)).toEqual([...all.gems].map(e => e.name).sort((a, b) => a.localeCompare(b)).slice(0, 2));
  expect(names('skills', {group: 'Kensei'})).toHaveLength(whole.classes.find(c => c.id === 'kensei')!.skills.length);
  const oath = names('passives', {q: 'oath'});
  expect(oath[0], 'a name with the word comes before a text with it').toMatch(/Oath/);
  expect(names('items', {q: 'enigma', sort: 'used'})[0], 'the whole name comes before all others').toBe('Enigma');
  expect(names('affixes', {q: 'LUCK'}), 'what it does counts too').toContain('Fortunate');
  expect(names('items', {sort: 'damage', q: 'diamond sword'})[0]).toMatch(/Diamond/);
  const hard = sift('materials', all.materials, {...none, sort: 'hardness'}, new Map(), {}).map(e => Number(e.facts[0]![1]));
  expect(hard).toEqual([...hard].sort((a, b) => b - a));
  const [first] = names('spells', {sort: 'used'});
  expect(usage.spells[one('spells', first!).id]!.length).toBe(Math.max(...Object.values(usage.spells).map(l => l.length)));
  expect(names('items', {q: 'zzz'})).toEqual([]);
});
test('the table of items has the columns that fit what is listed', () => {
  const columns = (group: string, type: EntryType = 'items') => columnsFor(type, all[type].filter(e => !group || e.groups.includes(group))).map(c => c.name);
  expect(columns('')).toEqual(['Damage', 'Speed']);
  expect(columns('Helmet')).toEqual(['Armor', 'Toughness']);
  expect(columns('Ring')).toEqual(['What it does']);
  expect(columns('', 'spells')).toEqual(['Cooldown', 'Mana']);
  expect(columns('', 'materials')).toEqual(['Hardness', 'Density', 'Flexibility']);
});

test('only what can go into a build is ranked', () => {
  expect(Object.keys(TYPES).filter(t => rankingsOf(t as EntryType, catalog, chain).length)).toEqual(['items', 'spells', 'passives', 'skills', 'beams']);
});
test('an item is ranked for the place where it does most, and goes there', () => {
  const items = worth('items'), of = (name: string) => items.get(one('items', name).id)!;
  expect([...items.values()].filter(w => w.gain === undefined && !w.worn), 'every item has a number').toEqual([]);
  expect(items.size, 'one item says itself that it goes nowhere').toBe(all.items.length - 1);
  expect(of('Aethersent Hood')).toMatchObject({to: '/build/gear?slot=helmet', key: 'helmet item eternal_starlight:aethersent_hood'});
  expect(of('Rage of Stars').to).toBe('/build/gear?slot=weapon');
  expect(of('Ring of Suffering')).toMatchObject({worn: true, to: expect.stringMatching(/slot=ring/)});
  const cap = [...items.values()].find(w => w.item?.category === 'Shield')!, b = structuredClone(chain);
  expect(cap.to).toBe('/build/gear?slot=offhand');
  cap.put(b);
  expect(b.offhand.item).toBe(cap.id);
}, 20000);
test('a curio whose slot the build lacks brings the slot along', () => {
  const scroll = one('items', all.items.find(e => e.groups.includes('Scroll'))!.name), w = worth('items').get(scroll.id)!, b = structuredClone(chain);
  expect(chain.curios.some(c => c.slot === 'scroll')).toBe(false);
  expect(w).toMatchObject({to: '/build/gear?slot=scroll', warning: 'Your build has no scroll slot yet. This adds one.'});
  w.put(b);
  expect(b.curios.filter(c => c.slot === 'scroll').map(c => c.gear.item)).toEqual([scroll.id]);
  expect(slotsOf(b).some(s => s.key === 'scroll')).toBe(true);
});
test('a skill is ranked at rank 5, also for a class that the build does not have', () => {
  const skills = worth('skills'), of = (name: string) => skills.get(one('skills', name).id)!;
  expect(of('Reap')).toMatchObject({worn: true, to: '/build/skills'});
  const rage = of('Boa'), b = structuredClone(chain);
  expect(rage).toMatchObject({worn: false, warning: 'Your build does not have Kensei. This adds the class too. It needs Viper first.'});
  rage.put(b);
  expect(b.classes.at(-1)).toMatchObject({id: 'kensei', skills: {Boa: 5}});
  expect([...skills.values()].filter(w => w.none === 'Not counted').every(w => w.gain === undefined)).toBe(true);
  expect([...skills.values()].some(w => (w.gain ?? 0) >= 1)).toBe(true);
});
test('spells and beams follow the rules of the Builder', () => {
  const spells = worth('spells'), beams = worth('beams');
  expect(spells.get(one('spells', 'Echoing Blood Strikes').id)).toMatchObject({gain: undefined, none: 'Not ranked', to: '/build/spells'});
  expect(beams.get('superior_lib:greater_fire_beam')).toMatchObject({key: 'spells add superior_lib:greater_fire_beam', gain: expect.any(Number)});
});
test('the most damage comes first, and doubtful or unranked entries last', () => {
  const w = worth('spells'), list = sift('spells', all.spells, none, w, usage.spells);
  expect(list.slice(0, 2).map(e => e.name)).toEqual(['Summon Mini-Plaguebringer', 'Solar Chorus']);
  const at = list.findIndex(e => w.get(e.id)!.doubt);
  expect(list.slice(at).every(e => w.get(e.id)!.doubt)).toBe(true);
});
test('what the build has already does not lead the list, although a second one would add as much', () => {
  const w = worth('passives'), list = sift('passives', all.passives, none, w, usage.passives), at = list.findIndex(e => w.get(e.id)!.worn);
  expect(at).toBeGreaterThan(5);
  expect(w.get(list[at - 1]!.id)!.gain).toBeGreaterThanOrEqual(0);
});

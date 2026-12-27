import {test} from 'vitest';
import assert from 'node:assert/strict';
import * as L from '../../src/engine/logic.js';

const gear = (item = '') => ({item, parts: null, affixes: [], gems: [], enchants: []});
const build = () => ({
  id: '', name: 'B', classes: [], weapon: gear('sword'), offhand: gear(), armor: [gear(), gear(), gear(), gear()],
  curios: [{slot: 'belt', gear: gear()}, {slot: 'ring', gear: gear('a')}, {slot: 'ring', gear: gear()}], spells: [], passives: [], small: {}, elixirs: [],
});
const DEFAULTS = {belt: 1, ring: 2, spellbook: 1};

test('numbers are short and signed', () => {
  assert.equal(L.short(219.31), '219');
  assert.equal(L.short(7.46), '7.5');
  assert.equal(L.short(12345), '12.3k');
  assert.equal(L.short(1.6e6), '1.6M');
  assert.equal(L.short(0), '0');
  assert.equal(L.gain(12.34), '+12.3');
  assert.equal(L.gain(-4), '-4');
  assert.equal(L.gain(0.001), '0');
});
test('search ignores accents, case and word order', () => {
  const list = [{name: 'Jörmungandr', kind: 'Skill'}, {name: 'Ring of Suffering', kind: 'Ring', text: 'pain'}];
  assert.deepEqual(L.pick(list, {text: 'jormun'}).map(x => x.name), ['Jörmungandr']);
  assert.deepEqual(L.pick(list, {text: 'suffering ring'}).map(x => x.name), ['Ring of Suffering']);
  assert.deepEqual(L.pick(list, {text: 'pain'}).length, 1);
  assert.deepEqual(L.pick(list, {text: ''}).length, 2);
});
test('choices are filtered and sorted by damage gained, unknown last', () => {
  const list = [{id: 'a', name: 'A', mod: 'x'}, {id: 'b', name: 'B', mod: 'y'}, {id: 'c', name: 'C', mod: 'x'}, {id: 'd', name: 'D', mod: 'x'}];
  const gains = {a: 1, b: 9, c: 5};
  assert.deepEqual(L.pick(list, {gains, sort: 'dps'}).map(x => x.id), ['b', 'c', 'a', 'd']);
  assert.deepEqual(L.pick(list, {gains, sort: 'name', filters: {mod: 'x'}}).map(x => x.id), ['a', 'c', 'd']);
});
test('a name that starts with the search comes before one that only mentions it', () => {
  const list = [{id: 'a', name: 'Old ring', text: 'fire'}, {id: 'b', name: 'Fire ring'}];
  assert.deepEqual(L.pick(list, {text: 'fire', gains: {a: 5, b: 0}, sort: 'dps'}).map(x => x.id), ['b', 'a']);
});
test('gear is found and replaced by its place', () => {
  const b = build();
  assert.equal(L.gearAt(b, {on: 'weapon'}).item, 'sword');
  assert.equal(L.gearAt(b, {on: 'curio', n: 1}).item, 'a');
  L.gearAt(b, {on: 'armor', n: 2}).item = 'legs';
  assert.equal(b.armor[2].item, 'legs');
  assert.equal(L.gearAt(b, {on: 'curio', n: 99}), undefined);
});
test('a new item keeps the gems and drops the modular parts', () => {
  const g = {...gear(), parts: {id: 'x'}, gems: [{id: 'g', rarity: 'rare'}]};
  L.equip(g, 'axe');
  assert.deepEqual([g.item, g.parts, g.gems.length], ['axe', null, 1]);
  L.equipParts(g, {id: 'handle', material: 'iron', slots: {}});
  assert.deepEqual([g.item, g.parts.id], ['', 'handle']);
});
test('curio slots are grouped by kind and show what is above the default', () => {
  const g = L.slotGroups(build(), DEFAULTS);
  assert.deepEqual(g.map(x => [x.slot, x.at, x.normal]), [['belt', [0], 1], ['ring', [1, 2], 2], ['spellbook', [], 1]]);
});
test('slots are added after their own kind and removed from the emptiest end', () => {
  const b = build();
  L.addSlot(b, 'belt');
  assert.deepEqual(b.curios.map(c => c.slot), ['belt', 'belt', 'ring', 'ring']);
  L.addSlot(b, 'spellstone');
  assert.equal(b.curios.at(-1).slot, 'spellstone');
  L.removeSlot(b, 'ring');
  assert.deepEqual(b.curios.filter(c => c.slot === 'ring').map(c => c.gear.item), ['a']);
  L.removeSlot(b, 'nothing');
});
test('one curio slot can be named to go', () => {
  const b = {curios: [{slot: 'ring', gear: {item: 'a'}}, {slot: 'charm', gear: {item: 'c'}}, {slot: 'ring', gear: {item: ''}}]};
  L.removeSlot(b, 'ring', 0);
  assert.deepEqual(b.curios.map(c => c.slot + c.gear.item), ['charmc', 'ring']);
  L.removeSlot(b, 'ring', 0);
  assert.deepEqual(b.curios.map(c => c.slot + c.gear.item), ['charmc'], 'a number that is of another kind does not count');
});
const SKILL = {name: 'Tree', options: [[1, ['Oak', 'Elm']], [3, ['Red', 'Blue']]], perks: []};
test('ranks can be raised, lowered and cleared', () => {
  const c = {id: 'x', skills: {}, picks: [], mastery: []};
  L.setRank(c, SKILL, 3);
  assert.equal(c.skills.Tree, 3);
  L.setRank(c, SKILL, 3);
  assert.equal(c.skills.Tree, 2, 'pressing the current rank takes one off');
  L.setRank(c, SKILL, 0);
  assert.ok(!('Tree' in c.skills));
});
test('choices go away when the rank no longer reaches them', () => {
  const c = {id: 'x', skills: {}, picks: [], mastery: []};
  L.setRank(c, SKILL, 5);
  L.choose(c, SKILL, 1, 'Oak');
  L.choose(c, SKILL, 3, 'Red');
  L.choose(c, SKILL, 3, 'Blue');
  assert.deepEqual(c.picks, ['Tree|Blue', 'Tree|Oak']);
  L.setRank(c, SKILL, 2);
  assert.deepEqual(c.picks, ['Tree|Oak']);
  L.choose(c, SKILL, 1, 'Oak');
  assert.deepEqual(c.picks, [], 'pressing the chosen one clears it');
});
test('mastery picks one of each tier and can be cleared', () => {
  const c = {id: 'x', mastery: []};
  L.setMastery(c, 2, 1);
  assert.deepEqual(c.mastery, [0, 0, 1]);
  L.setMastery(c, 2, 1);
  assert.deepEqual(c.mastery, [0, 0, 0]);
});
const CAT = {
  materials: [{id: 'oak', groups: ['wood']}, {id: 'iron', groups: ['metal']}, {id: 'diamond', groups: ['crystal']}],
  parts: {
    handle: {name: 'Handle', materials: ['wood', 'metal'], slots: [{key: '0', name: 'Blade', fits: ['blade', 'gone']}]},
    blade: {name: 'Blade', materials: ['crystal'], slots: []},
  },
};
test('parts know which materials fit', () => {
  assert.deepEqual(L.materialsFor(CAT, 'handle').map(m => m.id), ['oak', 'iron']);
  assert.equal(L.freshPart(CAT, 'handle', 'iron').material, 'iron');
  assert.equal(L.freshPart(CAT, 'blade', 'iron').material, 'diamond');
});
test('a weapon is shown as a list of its places', () => {
  const p = {id: 'handle', material: 'oak', slots: {0: {id: 'blade', material: 'diamond', slots: {}}}};
  assert.deepEqual(L.partRows(CAT, p).map(r => [r.name, r.path, r.part?.id]), [['Base', [], 'handle'], ['Blade', ['0'], 'blade']]);
  assert.deepEqual(L.partRows(CAT, {...p, slots: {}})[1].part, undefined);
  assert.deepEqual(L.partRows(CAT, p)[1].fits, ['blade'], 'parts the pack no longer has are left out');
});
test('a part can be swapped and taken off', () => {
  const p = {id: 'handle', material: 'oak', slots: {}};
  L.setPart(CAT, p, ['0'], 'blade');
  assert.equal(p.slots[0].material, 'diamond');
  L.setPart(CAT, p, ['0'], '');
  assert.deepEqual(p.slots, {});
});
test('changes can be undone and redone', () => {
  const h = L.history(3);
  h.add('a'); h.add('b'); h.add('b'); h.add('c');
  assert.equal(h.undo(), 'b');
  assert.equal(h.undo(), 'a');
  assert.equal(h.undo(), undefined);
  assert.equal(h.redo(), 'b');
  h.add('d');
  assert.equal(h.redo(), undefined);
  h.add('e'); h.add('f');
  assert.equal(h.undo(), 'e');
  assert.equal(h.undo(), 'd');
  assert.equal(h.undo(), undefined, 'only the last three are kept');
});
test('two builds are compared by what differs', () => {
  const stat = (name, value, text) => ({name, value, text});
  const a = {stats: [stat('Armor', 5, '5'), stat('Luck', 1, '1')]}, b = {stats: [stat('Armor', 5, '5'), stat('Speed', 2, '2')]};
  assert.deepEqual(L.statDiff(a, b), [
    {name: 'Luck', a: '1', b: 'none', better: ''}, {name: 'Speed', a: 'none', b: '2', better: ''},
  ].map(r => ({...r, better: r.name === 'Luck' ? 'a' : 'b'})));
});

const WORKSHOP = {
  parts: {
    handle: {materials: ['metal', 'wood'], slots: [{key: '0', name: 'Blade', fits: ['blade']}]}, blade: {materials: ['metal'], slots: []},
  },
  materials: [{id: 'gold', name: 'Gold', groups: ['metal']}, {id: 'oak', name: 'Oak', groups: ['wood']}],
};
test('one material goes on every part that can take it', () => {
  const whole = {id: 'handle', material: 'gold', slots: {0: {id: 'blade', material: 'gold', slots: {}}}};
  const oak = L.withMaterial(WORKSHOP, whole, 'oak');
  assert.deepEqual([oak.material, oak.slots[0].material], ['oak', 'gold']);
  assert.equal(whole.material, 'gold');
});
test('the workshop puts the weapons of your classes first', () => {
  const list = [{id: 'a', name: 'Axe', group: 'Axes', classes: []}, {id: 'b', name: 'Bow', group: 'Bows', classes: ['Nomad']}, {id: 'c', name: 'Cutlass', group: 'Swords', classes: ['Pirate']}];
  assert.deepEqual(L.weaponGroups(list, ['Nomad']).map(g => [g.name, g.list.map(w => w.id)]), [['For your classes', ['b']], ['Axes', ['a']], ['Swords', ['c']]]);
  assert.deepEqual(L.weaponGroups(list, []).map(g => g.name), ['Axes', 'Bows', 'Swords']);
});

test('numbers to set are grouped, and an average shows what it would be', () => {
  const rows = L.numberRows([
    {name: 'Bloodlust', value: 80, average: null, kind: 'count'},
    {name: 'Kills per minute', value: 0, average: null, kind: 'rate'},
    {name: 'Average Rend', value: 3.14159, average: 3.14159, kind: 'average'},
    {name: 'Average Venom', value: 5, average: 1.25, kind: 'average'},
  ], {Bloodlust: 80, 'Average Venom': 5});
  assert.deepEqual(rows.count.map(r => r.name), ['Bloodlust']);
  assert.deepEqual(rows.rate.map(r => r.set), [false]);
  assert.deepEqual(rows.average.map(r => [r.label, r.value, r.back]), [['Rend', 3.14, null], ['Venom', 5, 1.25]]);
});
test('a condition of an older build can be switched off again', () => {
  assert.deepEqual(L.switchTo(['Headshot, You are sprinting', 'Target is boss'], 'Headshot', false), ['You are sprinting', 'Target is boss']);
  assert.deepEqual(L.switchTo(['Headshot'], 'Target is boss', true), ['Headshot', 'Target is boss']);
});
test('a weapon is not named after its adapter or handle', () => {
  assert.deepEqual(['tool_adapter', 'handheld_handle', 'axe_throwing', 'blade_katana'].map(L.isMainPart), [false, false, true, true]);
});
test('the site can hide all guide builds, a group or a single one', () => {
  const shown = (hideGuideBuilds, id) => L.guideShown({hideGuideBuilds}, id);
  assert.ok(shown(false, 'beam-epic') && shown([], 'beam-epic'));
  assert.ok(!shown(true, 'beam-epic'));
  assert.ok(!shown(['beam-epic'], 'beam-epic') && shown(['beam-epic'], 'beam-mythic'));
  assert.ok(!shown(['slam'], 'slam-crafted') && shown(['slam'], 'beam-crafted'));
  assert.ok(!shown([' Slam '], 'slam-epic'), 'capitals and spaces do not matter');
});
test('settings that cannot be read hide the guide builds', () => {
  for (const s of [null, undefined, {}, {hideGuideBuilds: 'yes'}]) assert.ok(!L.guideShown(s, 'beam-epic'));
});
test('the site can hide the damage guides or single pages', () => {
  const shown = (hideGuidePages, url) => L.pageShown({hideGuidePages}, url), beam = '/pages/max-damage.html#beam', spell = '/pages/max-spell.html', commands = '/pages/commands.html';
  assert.ok(shown(false, beam) && shown(undefined, beam), 'shown unless the settings say otherwise');
  assert.ok(!shown(true, beam) && !shown(true, spell));
  for (const url of [commands, '/pages/all-builds.html#builds/kensei', '/builder', 'home', '/codex/index.html#all', '/api/table/beams']) assert.ok(shown(true, url), url);
  assert.ok(!shown(['Max-Spell '], spell) && shown(['max-spell'], beam));
  assert.ok(!shown(['commands'], commands));
});
test('settings that cannot be read hide the damage guides only', () => {
  for (const s of [null, undefined, {hideGuidePages: 'yes'}]) assert.ok(!L.pageShown(s, '/pages/max-spell.html') && L.pageShown(s, '/pages/commands.html'));
});
test('a missing number does not break the page', () => {
  for (const v of [null, undefined, NaN, Infinity]) {
    assert.equal(L.short(v), '?');
    assert.equal(L.gain(v), '?');
  }
});
test('one build the engine cannot work out does not hide the others', async () => {
  const all = ['good', 'bad', 'fine'].map(id => ({id, name: id.toUpperCase(), classes: []}));
  const engine = async builds => {
    if (builds.some(b => b.id === 'bad')) throw Error('stopped');
    return builds.map(b => ({id: b.id, name: b.name, classes: [], dps: 5, target: 'Boss'}));
  };
  const rows = await L.summaries(all, engine);
  assert.deepEqual(rows.map(r => [r.id, r.dps, !!r.failed]), [['good', 5, false], ['bad', null, true], ['fine', 5, false]]);
  assert.equal(rows[1].name, 'BAD');
  assert.deepEqual(rows[1].classes, []);
});
test('builds are worked out together when nothing is wrong', async () => {
  let asked = 0;
  await L.summaries([{id: 'a'}, {id: 'b'}], async builds => (asked++, builds));
  assert.equal(asked, 1);
});

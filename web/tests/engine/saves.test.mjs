import {test} from 'vitest';
import assert from 'node:assert/strict';
import {saves, readBackup} from '../../src/engine/saves.js';

/** Works like localStorage, with room for `room` characters. */
function browser(room = Infinity) {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: n => [...m.keys()][n] ?? null,
    getItem: k => m.get(k) ?? null,
    removeItem: k => void m.delete(k),
    setItem(k, v) {
      const used = [...m].reduce((n, [a, b]) => n + (a === k ? 0 : a.length + b.length), 0);
      if (used + k.length + v.length > room) throw Error('QuotaExceededError');
      m.set(k, String(v));
    },
  };
}
const build = (name, id = '') => ({id, name, classes: []});
const names = s => s.list().map(b => b.name);

test('a build is still there after a reload', () => {
  const b = browser(), saved = saves(b).save(build('A'));
  assert.ok(saved.id);
  assert.deepEqual(saves(b).get(saved.id), saved);
});
test('saving again replaces the build and moves it to the front', async () => {
  const s = saves(browser()), a = s.save(build('A'));
  await new Promise(r => setTimeout(r, 5));
  s.save(build('B'));
  await new Promise(r => setTimeout(r, 5));
  s.save({...a, name: 'A2'});
  assert.deepEqual(names(s), ['A2', 'B']);
});
test('two tabs keep each other’s builds', () => {
  const b = browser(), one = saves(b), two = saves(b);
  one.list(); two.list();
  one.save(build('One')); two.save(build('Two'));
  assert.deepEqual(names(saves(b)).sort(), ['One', 'Two']);
});
test('builds are copied and deleted', () => {
  const s = saves(browser()), a = s.save(build('A')), c = s.copy(a.id);
  assert.equal(c.name, 'A (copy)');
  assert.notEqual(c.id, a.id);
  s.remove(a.id);
  assert.deepEqual(names(s), ['A (copy)']);
  assert.throws(() => s.remove(a.id), /no longer there/);
  assert.throws(() => s.get(a.id), /no longer there/);
  assert.throws(() => s.copy(a.id), /no longer there/);
});
test('full storage gives a message and keeps the old version', () => {
  const s = saves(browser(300)), a = s.save(build('A'));
  assert.throws(() => s.save({...a, name: 'x'.repeat(500)}), /no room/);
  assert.equal(s.get(a.id).name, 'A');
});
test('a damaged entry is kept aside and the others still load', () => {
  const b = browser();
  saves(b).save(build('Good'));
  b.setItem('build:bad', '{"at":1,"bui');
  b.setItem('build:odd', '{"at":1,"build":{"name":"no classes"}}');
  b.setItem('other', 'not ours');
  const s = saves(b);
  assert.deepEqual(names(s), ['Good']);
  assert.match(s.message(), /set aside/);
  const kept = Array.from({length: b.length}, (_, n) => b.key(n)).filter(k => k.startsWith('damaged:'));
  assert.deepEqual(kept.map(k => b.getItem(k)).sort(), ['{"at":1,"bui', '{"at":1,"build":{"name":"no classes"}}'].sort());
});
test('a backup goes back into an empty browser in the same order', async () => {
  const s = saves(browser());
  for (const n of ['A', 'B', 'C']) { s.save(build(n)); await new Promise(r => setTimeout(r, 3)); }
  const other = saves(browser());
  assert.deepEqual(other.add(readBackup(s.backup())), {added: 3, known: 0});
  assert.deepEqual(names(other), ['C', 'B', 'A']);
  assert.deepEqual(other.add(readBackup(s.backup())), {added: 0, known: 3});
});
test('loading never overwrites a build', () => {
  const s = saves(browser()), a = s.save(build('Mine', 'x1'));
  assert.deepEqual(s.add([build('Theirs', 'x1')]), {added: 1, known: 0});
  assert.equal(s.get(a.id).name, 'Mine');
  assert.deepEqual(names(s).sort(), ['Mine', 'Theirs']);
});
test('the desktop file can be read, other files cannot', () => {
  assert.equal(readBackup('{"version":1,"builds":[{"id":"6","name":"D","classes":[]}]}')[0].name, 'D');
  for (const bad of ['', '[]', '{}', '{"builds":5}', 'null', 'SB1-abc']) assert.throws(() => readBackup(bad), /not a backup/, bad);
});

test('a new name changes nothing else, not even the place in the list', async () => {
  const s = saves(browser()), a = s.save(build('A'));
  await new Promise(r => setTimeout(r, 5));
  s.save(build('B'));
  s.rename(a.id, 'C');
  assert.deepEqual(names(s), ['B', 'C']);
  assert.deepEqual(s.get(a.id), {...a, name: 'C'});
  assert.throws(() => s.rename('gone', 'D'), /no longer there/);
});

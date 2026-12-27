import {readFileSync} from 'node:fs';
import {beforeEach, expect, test, vi} from 'vitest';
import {call} from '../../src/engine/engine.js';
import type {Build} from '../../src/engine/types';

const wasm = new WebAssembly.Module(readFileSync(new URL('../../public/engine.wasm', import.meta.url)));
type Message = {id: number; method: string; path: string; body: string};

/** Stands in for the browser's Worker and runs the real engine, one request after the other. */
class EngineWorker {
  static all: EngineWorker[] = [];
  asked: string[] = [];
  onmessage?: (event: {data: object}) => void;
  engine = new WebAssembly.Instance(wasm, {}).exports;
  queue = Promise.resolve();
  constructor() { EngineWorker.all.push(this); }
  terminate() {}
  postMessage({id, method, path, body}: Message) {
    this.queue = this.queue.then(() => new Promise<void>(done => setTimeout(() => {
      this.asked.push(path);
      this.onmessage!({data: {id, began: true}});
      this.onmessage!({data: {id, ...call(this.engine, method, path, body)}});
      done();
    })));
  }
}

let engine: typeof import('../../src/engine/client');
beforeEach(async () => {
  EngineWorker.all = [];
  vi.stubGlobal('Worker', EngineWorker);
  vi.resetModules();
  engine = await import('../../src/engine/client');
});
const asked = (path: string) => EngineWorker.all.flatMap(w => w.asked).filter(p => p.endsWith(path)).length;

test('the first ready build does 764 damage per second', async () => {
  const {report, cost, analysis, warnings} = await engine.evaluate(await engine.readyBuild(0));
  expect(Math.round(report.dps)).toBe(764);
  expect(cost.total).toBe(131);
  expect(analysis.ratings).toHaveLength(6);
  expect(warnings[0]).toHaveProperty('place');
});

test('a build comes back the same through its code', async () => {
  const build = await engine.readyBuild(0), {code, parts} = await engine.exportBuild(build);
  expect(code).toMatch(/^SB1-/);
  expect(parts.join('\n')).toContain(code);
  expect(await engine.importBuild(code)).toEqual({build, skipped: []});
});

test('text without a code is refused in the words of the engine', async () => {
  await expect(engine.importBuild('nonsense')).rejects.toThrow('No build code found. It starts with SB1-.');
});

test('an empty and a starter build', async () => {
  expect((await engine.newBuild()).classes).toEqual([]);
  expect((await engine.starter('bloodripper')).classes[0]!.id).toBe('bloodripper');
});

test('summaries name each build and mark the damaged ones', async () => {
  const build = await engine.readyBuild(0);
  const [good, bad] = await engine.summaries([{...build, id: 'a'}, {id: 'b'} as Build]);
  expect(good).toMatchObject({id: 'a', name: 'Execution chain', classes: ['bloodripper', 'berserker']});
  expect(bad).toEqual({id: 'b', damaged: true});
});

test('builds from older versions get what they lack', async () => {
  const {builds, skipped} = await engine.tidy([{name: 'Old', classes: []}, {name: 'Not a build'}]);
  expect(skipped).toBe(1);
  expect(builds[0]).toMatchObject({name: 'Old', roll: 'middle', target: {name: 'Training dummy'}});
});

test('the catalog is asked for once', async () => {
  const [a, b] = await Promise.all([engine.getCatalog(), engine.getCatalog()]);
  expect(a).toBe(b);
  expect(asked('catalog')).toBe(1);
});

test('the catalog is asked for again after a failure', async () => {
  const post = vi.spyOn(EngineWorker.prototype, 'postMessage').mockImplementationOnce(function (this: EngineWorker, {id}) {
    setTimeout(() => this.onmessage!({data: {id, status: 500, text: '{"error":"no connection"}'}}));
  });
  await expect(engine.getCatalog()).rejects.toThrow('no connection');
  expect((await engine.getCatalog()).classes).toHaveLength(24);
  post.mockRestore();
});

test('the Paladin class is nowhere in the catalog, but gear named after it stays', async () => {
  const c = await engine.getCatalog();
  expect(c.classes.map(k => k.id)).not.toContain('paladin');
  expect(c.classes.flatMap(k => k.pairs.map(([id]) => id))).not.toContain('paladin');
  expect(c.starters.flatMap(s => [s.class, ...s.combo.map(([id]) => id)])).not.toContain('paladin');
  expect(c.mechanics.flatMap(m => [...m.makers, ...m.users].map(([id]) => id))).not.toContain('paladin');
  expect(Object.keys(c.class_parts)).not.toContain('paladin');
  expect(c.weapons.flatMap(w => w.classes)).not.toContain('Paladin');
  expect(c.items.map(i => i.name)).toContain('Paladin Sword');
});

test('ranking runs beside everything else', async () => {
  const build = await engine.readyBuild(0), order: string[] = [];
  const slow = engine.rank(build, {kind: 'passive'}).then(gains => { order.push('rank'); return gains; });
  await Promise.all([slow, engine.evaluate(build).then(() => order.push('evaluate'))]);
  expect(EngineWorker.all.map(w => w.asked.map(p => p.split('/').at(-1)))).toEqual([['0', 'evaluate'], ['rank']]);
  expect(Object.keys(await slow)).toHaveLength(677);
});

test('a newer ranking of the same slot replaces the older one', async () => {
  const build = await engine.readyBuild(0), place = {kind: 'curio', n: 0} as const;
  const first = engine.rank(build, place), second = engine.rank(build, place), other = engine.rank(build, {kind: 'curio', n: 1}), third = engine.rank(build, place);
  const results = await Promise.allSettled([first, second, other, third]);
  expect(results.map(r => r.status)).toEqual(['rejected', 'rejected', 'fulfilled', 'fulfilled']);
  expect(results.slice(0, 2).every(r => r.status === 'rejected' && engine.isReplaced(r.reason))).toBe(true);
  // Those that had not begun are never worked out.
  expect(asked('rank')).toBeLessThanOrEqual(3);
});

test('a failed ranking does not hold up the next', async () => {
  const build = await engine.readyBuild(0);
  const bad = engine.rank(build, {kind: 'nothing' as 'weapon'}), good = engine.rank(build, {kind: 'curio', n: 0});
  await expect(bad).rejects.toThrow('Nothing to rank there.');
  expect(Object.keys(await good).length).toBeGreaterThan(0);
});

test('builds of the page are ranked against the one they came from', async () => {
  const build = await engine.readyBuild(0), bare = {...build, weapon: {...build.weapon, parts: null}};
  const gains = await engine.rankThese(build, 'bare', {bare, same: build});
  expect(Math.round(gains.bare!)).toBe(129 - 764);
  expect(gains.same).toBe(0);
  const one = engine.rankThese(build, 'bare', {bare}), two = engine.rankThese(build, 'bare', {bare});
  await expect(one).rejects.toSatisfy(engine.isReplaced);
  await two;
});

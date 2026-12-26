// The browser engine must give the numbers of the desktop app. Run `node tools/build.mjs` first.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {call} from '../../ui/engine.js';

const at = p => new URL('../../' + p, import.meta.url);
const engine = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(at('public/engine.wasm'))), {}).exports;
const ask = (method, path, body) => {
  const r = call(engine, method, path, body === undefined ? '' : JSON.stringify(body));
  assert.equal(r.status, 200, path + r.text.slice(0, 200));
  return JSON.parse(r.text);
};
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a} instead of ${b}`);

const WAVES = ['Hammerfall', 'Geo Wave (Godkiller)'];

test('every ready-made build has the damage it has in the desktop app', () => {
  const all = JSON.parse(readFileSync(at('tests/reference.json')));
  assert.equal(all.length, 81);
  for (const want of all) {
    const b = ask('GET', '/api/builder/' + want.url), {report} = ask('POST', '/api/builder/evaluate', b);
    assert.equal(b.name, want.name);
    assert.deepEqual(report.parts.map(p => p.name).sort(), want.parts.map(p => p[0]).sort());
    // The desktop app leaves the weapon's damage out of Geo Wave. Here it counts, and all else stays the same.
    const sum = (list, name) => list.filter(([n]) => n === name).reduce((all, [, dps]) => all + dps, 0), names = [...new Set(want.parts.map(p => p[0]))];
    const more = names.map(name => [name, sum(report.parts.map(p => [p.name, p.dps]), name), sum(want.parts, name)]).reduce((all, [name, now, before]) => {
      if (!WAVES.includes(name)) near(now, before, `${want.name}: ${name}`);
      else assert.ok(now > before, `${want.name}: ${name}`);
      return all + now - before;
    }, 0);
    near(report.dps, want.dps + more, want.name);
    near(report.burst, want.burst + more, want.name);
  }
});
test('build codes from the desktop app open here', () => {
  for (const want of JSON.parse(readFileSync(at('tests/reference.json')))) {
    const {build, skipped} = ask('POST', '/api/builder/import', {text: want.code});
    assert.deepEqual(skipped, []);
    near(ask('POST', '/api/builder/evaluate', build).report.dps, ask('POST', '/api/builder/evaluate', ask('GET', '/api/builder/' + want.url)).report.dps, want.name);
  }
});
test('search and errors work', () => {
  assert.ok(ask('GET', '/api/search?q=ragnarok').length > 3);
  const r = call(engine, 'POST', '/api/builder/evaluate', '{');
  assert.equal(r.status, 400);
  assert.match(JSON.parse(r.text).error, /could not be read/);
});
test('the engine names no folder of the computer that built it', () => {
  const text = readFileSync(at('public/engine.wasm'), 'latin1');
  assert.ok(!/[A-Z]:\\(Users|Projects)/i.test(text));
});

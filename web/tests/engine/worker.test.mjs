import {test} from 'vitest';
import assert from 'node:assert/strict';
import {asker} from '../../src/engine/engine.js';

/** Works like the real worker: one request after the other, and a path with "stuck" never ends. */
function workers() {
  const all = [];
  const open = () => {
    const queue = [], w = {ended: false, terminate() { w.ended = true; }, postMessage(m) { queue.push(m); if (queue.length === 1) setTimeout(next); }};
    const say = data => w.ended || w.onmessage({data});
    function next() {
      const m = queue[0];
      if (!m || w.ended) return;
      say({id: m.id, began: true});
      if (m.path.includes('stuck')) return;
      say({id: m.id, status: 200, text: JSON.stringify(m.path)});
      queue.shift();
      setTimeout(next);
    }
    all.push(w);
    return w;
  };
  return {all, open};
}

test('a request that never ends is stopped, and those behind it are still answered', async () => {
  const {all, open} = workers(), {ask} = asker(open, 40);
  const stuck = ask('POST', 'stuck', {}), behind = ask('GET', 'next');
  await assert.rejects(stuck, /took too long/);
  assert.equal(await behind, 'next');
  assert.equal(await ask('GET', 'later'), 'later');
  assert.deepEqual(all.map(w => w.ended), [true, false]);
});
test('waiting for the engine to load does not count as work', async () => {
  let w;
  const {ask} = asker(() => (w = {terminate() { assert.fail('stopped'); }, postMessage() {}}), 20), answer = ask('GET', 'slow');
  await new Promise(r => setTimeout(r, 60));
  w.onmessage({data: {id: 1, began: true}});
  w.onmessage({data: {id: 1, status: 200, text: '"there"'}});
  assert.equal(await answer, 'there');
});

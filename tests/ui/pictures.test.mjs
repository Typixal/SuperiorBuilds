// The packs that src/bin/site.rs writes. Run `node tools/build.mjs` first.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {unpack} from '../../ui/pictures.js';

const at = p => new URL('../../public/pictures/' + p, import.meta.url);
test('every pack opens, and all but the last are full', () => {
  const files = readdirSync(at('')).length, start = 'data:image/png;base64,iVBORw0KGgo';
  for (let n = 0; n < files; n++) {
    const file = readFileSync(at(n + '.bin')), all = unpack(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    assert.ok(n === files - 1 ? all.length > 0 && all.length <= 256 : all.length === 256, `${n}: ${all.length}`);
    assert.ok(all.every(p => p.startsWith(start) || p === 'data:image/png;base64,'), 'pack ' + n);
  }
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

const dir = new URL('../../ui/', import.meta.url);
for (const f of readdirSync(dir).filter(f => f.endsWith('.js')))
  test(`${f} is a valid module`, () => {
    const r = spawnSync(process.execPath, ['--input-type=module', '--check'], {input: readFileSync(new URL(f, dir))});
    assert.equal(r.status, 0, String(r.stderr));
  });

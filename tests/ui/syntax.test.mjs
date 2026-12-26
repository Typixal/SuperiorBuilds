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

const content = new URL('../../content/', import.meta.url);
for (const f of ['codex/index.html', ...readdirSync(new URL('pages/', content)).map(f => 'pages/' + f)])
  test(`the scripts in ${f} are valid`, () => {
    for (const [, code] of readFileSync(new URL(f, content), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      const r = spawnSync(process.execPath, ['--check', '-'], {input: code});
      assert.equal(r.status, 0, String(r.stderr));
    }
  });

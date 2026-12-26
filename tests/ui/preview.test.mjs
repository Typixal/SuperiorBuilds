import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {request} from 'node:http';
import {fileURLToPath} from 'node:url';

const PORT = 8187, tool = fileURLToPath(new URL('../../tools/preview.mjs', import.meta.url));
const status = path => new Promise((done, failed) => request({host: '127.0.0.1', port: PORT, path}, r => { r.resume(); done(r.statusCode); }).on('error', failed).end());

test('the preview outlives addresses that make no sense', async () => {
  const server = spawn(process.execPath, [tool, PORT], {stdio: ['ignore', 'pipe', 'ignore']});
  try {
    await new Promise(ready => server.stdout.once('data', ready));
    for (const path of ['/%', '//', '/..%5cvercel.json']) assert.equal(await status(path), 404, path);
    assert.equal(await status('/'), 200);
  } finally {
    server.kill();
  }
});

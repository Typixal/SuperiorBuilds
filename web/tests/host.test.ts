// What the host is told in vercel.json. tests/site checks the finished site with it.
import {readFileSync} from 'node:fs';
import {expect, test} from 'vitest';

const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
const headers = (path: string) => Object.fromEntries((config.headers as {source: string; headers: {key: string; value: string}[]}[]).filter(h => new RegExp(`^${h.source}$`).test(path)).flatMap(h => h.headers.map(({key, value}) => [key, value])));

test('the site is built from web/', () => {
  expect(config).toMatchObject({framework: null, installCommand: 'npm ci --prefix web', buildCommand: 'npm run build --prefix web', outputDirectory: 'web/dist'});
});

test('only files of the site may load, no script in the page may run, and no other site may show it in a frame', () => {
  for (const path of ['/', '/classes/monk', '/assets/worker-1.js', '/engine.wasm']) expect(headers(path)).toMatchObject({
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  });
});

test('files with a changing name are kept by the browser, the others are asked for again', () => {
  expect(headers('/assets/index-1.js')['Cache-Control']).toBe('public, max-age=31536000, immutable');
  for (const path of ['/', '/settings.json', '/engine.wasm', '/data/builds.json']) expect(headers(path)['Cache-Control']).toBeUndefined();
});

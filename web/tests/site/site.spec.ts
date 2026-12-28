// The finished site, with the rules of vercel.json.
import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';

const saves: Record<string, string> = JSON.parse(readFileSync(new URL('../old-save.json', import.meta.url), 'utf8'));
const read = (name: string) => JSON.parse(readFileSync(new URL(`../../public/data/${name}.json`, import.meta.url), 'utf8'));
const main = (page: Page) => page.getByRole('main');

/** Brings a saved build of the old site along. */
const withBuild = (page: Page) => page.addInitScript(all => { for (const [key, value] of Object.entries(all)) localStorage.setItem(key, value); }, saves);
/** Notes everything that goes wrong on the way: blocked, missing, from elsewhere, or an error in the page or a worker. */
function faults(page: Page): string[] {
  const all: string[] = [], own = 'http://127.0.0.1:5188/';
  page.on('console', message => { if (message.type() === 'error') all.push(message.text()); });
  page.on('pageerror', error => all.push(error.message));
  page.on('request', request => { if (!request.url().startsWith(own) && !request.url().startsWith('data:')) all.push(`asks ${request.url()}`); });
  page.on('response', response => { if (response.status() >= 400) all.push(`${response.status()} ${response.url()}`); });
  page.on('requestfailed', request => { if (request.failure()?.errorText !== 'net::ERR_ABORTED') all.push(`${request.failure()?.errorText} ${request.url()}`); });
  return all;
}
/** Which requests went to the engine. */
const watchEngine = (page: Page) => page.addInitScript(() => {
  const asked: string[] = [], send = Worker.prototype.postMessage;
  Object.assign(window, {asked});
  Worker.prototype.postMessage = function (this: Worker, message: {path: string}, ...rest: []) { asked.push(message.path); send.call(this, message, ...rest); };
});
const asked = (page: Page) => page.evaluate(() => (window as unknown as {asked: string[]}).asked);

const PAGES = [
  '/', '/search?q=reap', '/build/start', '/build/start/class', '/build/start/playstyle', '/build/start/weapon', '/build/start/import', '/build/start/blank',
  '/builds', '/builds/execution-chain', '/builds/greater-lightning-beam-epic', '/my-builds', '/compare?with=execution-chain', '/classes', '/classes?view=compare', '/commands', '/commands?build=execution-chain', '/glossary', '/database',
  ...['items', 'spells', 'passives', 'skills', 'gems', 'affixes', 'enchantments', 'materials', 'multipliers', 'beams'].map(type => `/database/${type}`),
  ...['how-builds-work', 'seven-curses', 'passive-tree', 'gear', 'combos', 'codex-builds', 'max-damage', 'max-spell'].map(name => `/guides/${name}`),
  '/no/such/page',
];

for (const address of PAGES) test(`${address} loads with nothing blocked`, async ({page}) => {
  const wrong = faults(page);
  await page.goto(address);
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(wrong).toEqual([]);
});

test('every class page loads with nothing blocked', async ({page}) => {
  const wrong = faults(page);
  for (const {id, name} of read('classes')) {
    await page.goto(`/classes/${id}`);
    await expect(page.getByRole('heading', {level: 1})).toHaveText(name);
  }
  expect(wrong).toEqual([]);
});

test('the Builder works with nothing blocked, on every step, from a build that the old site saved', async ({page}) => {
  test.slow();
  const wrong = faults(page);
  await withBuild(page);
  await page.goto('/');
  await main(page).getByRole('button', {name: /Saved on the old site/}).click();
  await expect(page.getByTestId('dps')).toHaveText(/764/);
  for (const step of ['class', 'skills', 'gear?slot=weapon&make=shape', 'gear?slot=helmet', 'gear/browse?slot=helmet', 'spells', 'spells/browse', 'passives', 'passives/browse', 'review']) {
    await page.goto(`/build/${step}`);
    await expect(main(page)).toContainText(/\w{3}/);
    await page.waitForLoadState('networkidle');
  }
  await expect(page.getByTestId('dps')).toHaveText(/764/);
  expect(wrong).toEqual([]);
});

test('a shared build opens with nothing blocked', async ({page}) => {
  const wrong = faults(page), [{code}] = JSON.parse(readFileSync(new URL('../../../tests/reference.json', import.meta.url), 'utf8'));
  await page.goto(`/shared#${code}`);
  await expect(main(page)).toContainText('Venom crit duelist');
  expect(wrong).toEqual([]);
});

test('the policy is sent, and stops a script in the page and other sites', async ({page}) => {
  const answer = await page.goto('/');
  expect(answer!.headers()['content-security-policy']).toContain("script-src 'self' 'wasm-unsafe-eval'");
  const blocked = await page.evaluate(async () => {
    const seen: string[] = [];
    addEventListener('securitypolicyviolation', event => seen.push(event.violatedDirective));
    document.head.append(Object.assign(document.createElement('script'), {textContent: 'window.ran = true'}));
    await fetch('https://example.com/').catch(() => {});
    await new Promise(done => setTimeout(done, 100));
    return {seen, ran: 'ran' in window};
  });
  expect(blocked).toEqual({seen: expect.arrayContaining(['script-src-elem', 'connect-src']), ran: false});
});

test('the first page needs neither the engine nor its catalog', async ({page}) => {
  const files: string[] = [];
  page.on('request', request => files.push(new URL(request.url()).pathname));
  await watchEngine(page);
  await page.goto('/');
  await expect(main(page).getByRole('link', {name: 'Start a build'})).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(files).not.toContain('/engine.wasm');
  expect(await asked(page)).toEqual([]);
});

test('with saved builds the first page asks for their damage, but not for the catalog', async ({page}) => {
  await watchEngine(page);
  await withBuild(page);
  await page.goto('/');
  await expect(main(page).getByRole('button', {name: /Saved on the old site/})).toContainText('764');
  await page.waitForLoadState('networkidle');
  expect(await asked(page)).toEqual(['/api/builder/summary']);
});

test('every address that is no file is a page, but a missing file is missing', async ({request}) => {
  for (const path of ['/builds/execution-chain', '/pages/all-builds.html', '/codex/index.html', '/no/such/page', '/builder']) {
    const answer = await request.get(path);
    expect([path, answer.status(), (await answer.text()).includes('<div id="root">')]).toEqual([path, 200, true]);
  }
  for (const path of ['/assets/gone-1.js', '/data/gone.json', '/pictures/99.bin']) expect([path, (await request.get(path)).status()]).toEqual([path, 404]);
});

test('the preview outlives addresses that make no sense', async ({request}) => {
  for (const path of ['/%', '/..%5cvercel.json']) expect((await request.get(path)).status()).toBeLessThan(500);
  expect(await (await request.get('/..%5c..%5cvercel.json')).text()).not.toContain('installCommand');
});

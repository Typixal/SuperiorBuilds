import {readFileSync} from 'node:fs';
import {expect, test, type Page} from '@playwright/test';
import {main} from './open';

const rows = (page: Page) => main(page).getByRole('list', {name: 'Saved builds'}).getByRole('listitem'), row = (page: Page, name: string) => rows(page).filter({has: page.getByRole('heading', {name, exact: true})});
const names = (page: Page) => rows(page).getByRole('heading');
const stored = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('build:')).map(k => JSON.parse(localStorage.getItem(k)!).build.name).sort());
/** Saves ready builds. The last one is the newest. Then it goes to the page. */
async function save(page: Page, all: [n: number, name: string][], open?: string) {
  await page.goto('/no/such/page');
  await page.evaluate(async ([all, open]) => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    for (const [i, [n, name]] of all!.entries()) localStorage.setItem(`build:t${i}`, JSON.stringify({at: 1000 + i, build: {...await engine.readyBuild(n), id: `t${i}`, name}}));
    if (open) sessionStorage.setItem('sb:open', JSON.stringify({id: open}));
  }, [all, open] as const);
  await page.goto('/my-builds');
}
const TWO: [number, string][] = [[0, 'My chain'], [19, 'My stalker']];

test('every saved build, newest first, with its damage, target and classes, and the open one marked', async ({page}) => {
  await save(page, TWO, 't0');
  await expect(main(page).getByRole('heading', {level: 1})).toHaveText('Your builds');
  await expect(names(page)).toHaveText(['My stalker', 'My chain']);
  await expect(row(page, 'My chain')).toContainText(/764\s*DPS/);
  await expect(row(page, 'My chain')).toContainText('Bloodripper and Berserker, against Training dummy');
  await expect(row(page, 'My chain')).toContainText('Open now');
  await expect(row(page, 'My stalker')).not.toContainText('Open now');
});

test('a build opens in the Builder', async ({page}) => {
  await save(page, TWO);
  await row(page, 'My chain').getByRole('button', {name: 'Open My chain'}).click();
  await expect(page).toHaveURL('/build/review');
  await expect(main(page).getByRole('heading', {level: 1})).toHaveText('My chain');
});

test('any build can be renamed, also the open one', async ({page}) => {
  await save(page, TWO, 't0');
  await expect(row(page, 'My chain')).toContainText('Open now');
  for (const [from, to] of [['My stalker', 'Night'], ['My chain', 'Day']] as const) {
    await row(page, from).getByRole('button', {name: `Rename ${from}`}).click();
    await expect(main(page).getByRole('textbox', {name: 'Build name'})).toBeFocused();
    await main(page).getByRole('textbox', {name: 'Build name'}).fill(to);
    await page.keyboard.press('Enter');
    await expect(row(page, to).getByRole('button', {name: `Rename ${to}`})).toBeFocused();
  }
  await row(page, 'Day').getByRole('button', {name: 'Rename Day'}).click();
  await main(page).getByRole('textbox', {name: 'Build name'}).fill('Nothing');
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(names(page)).toHaveText(['Day', 'Night']);
});

test('a copy stands beside the original', async ({page}) => {
  await save(page, TWO);
  await row(page, 'My chain').getByRole('button', {name: 'Copy My chain'}).click();
  await expect(names(page)).toHaveText(['My chain (copy)', 'My stalker', 'My chain']);
  await expect(row(page, 'My chain (copy)')).toContainText('764');
  expect(await stored(page)).toEqual(['My chain', 'My chain (copy)', 'My stalker']);
});

test('deleting takes a second press, and going elsewhere calls it off', async ({page}) => {
  await save(page, TWO);
  const remove = row(page, 'My chain').getByRole('button', {name: /^Delete/});
  await remove.click();
  await expect(remove).toHaveText('Delete for good?');
  await page.keyboard.press('Shift+Tab');
  await expect(remove).toHaveText('Delete');
  await remove.click();
  await row(page, 'My stalker').getByRole('button', {name: /^Delete/}).click();
  await expect(remove, 'only one asks at a time').toHaveText('Delete');
  expect(await stored(page)).toHaveLength(2);
  await remove.click();
  await remove.click();
  await expect(names(page)).toHaveText(['My stalker']);
  await expect(main(page).getByRole('status')).toContainText('“My chain” is deleted.');
  expect(await stored(page)).toEqual(['My stalker']);
});

test('the open build can be deleted, and does not come back', async ({page}) => {
  await save(page, TWO, 't0');
  const remove = row(page, 'My chain').getByRole('button', {name: /^Delete/});
  await remove.click();
  await remove.click();
  await expect(names(page)).toHaveText(['My stalker']);
  await page.goto('/build/gear');
  await expect(main(page).getByRole('heading', {level: 1})).toHaveText('My stalker');
  expect(await stored(page)).toEqual(['My stalker']);
});

test('a build that cannot be worked out says so and can be deleted, and a damaged one is set aside', async ({page}) => {
  await save(page, TWO);
  await expect(row(page, 'My chain')).toContainText('764');
  await page.route('**/engine.wasm', route => route.abort());
  await page.evaluate(() => localStorage.setItem('build:cut', '{"at":2,"bui'));
  await page.reload();
  await expect(main(page)).toContainText('A saved build could not be read. It was set aside');
  await expect(row(page, 'My chain')).toContainText('The damage of this build could not be worked out.');
  const remove = row(page, 'My chain').getByRole('button', {name: /^Delete/});
  await remove.click();
  await remove.click();
  await expect(names(page)).toHaveText(['My stalker']);
});

test('a backup downloads, and loading it brings back what is missing', async ({page}) => {
  await save(page, TWO);
  const [file] = await Promise.all([page.waitForEvent('download'), main(page).getByRole('button', {name: 'Download a backup'}).click()]);
  expect(file.suggestedFilename()).toMatch(/^superior-builds-\d{4}-\d\d-\d\d\.json$/);
  const text = readFileSync(await file.path(), 'utf8');
  expect(JSON.parse(text)).toMatchObject({version: 1, builds: [{name: 'My stalker'}, {name: 'My chain'}]});
  const remove = row(page, 'My chain').getByRole('button', {name: /^Delete/});
  await remove.click();
  await remove.click();
  await expect(rows(page)).toHaveCount(1);
  await main(page).getByLabel('Backup file').setInputFiles({name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text)});
  await expect(main(page).getByRole('status')).toContainText('1 build added, 1 build you already had.');
  await expect(rows(page)).toHaveCount(2);
  expect(await stored(page)).toEqual(['My chain', 'My stalker']);
});

test('the builds of the desktop app load too, and what is no build is counted', async ({page}) => {
  await save(page, TWO);
  const builds = await page.evaluate(() => [{...JSON.parse(localStorage.getItem('build:t0')!).build, id: 'desk', name: 'From the desktop'}, 7]);
  await main(page).getByLabel('Backup file').setInputFiles({name: 'builds.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({version: 1, builds}))});
  await expect(main(page).getByRole('status')).toContainText('1 build added, 1 build could not be read.');
  await expect(names(page).first()).toHaveText('From the desktop');
});

test('a wrong file changes nothing', async ({page}) => {
  await save(page, TWO);
  await main(page).getByLabel('Backup file').setInputFiles({name: 'cat.json', mimeType: 'application/json', buffer: Buffer.from('meow')});
  await expect(main(page)).toContainText('That is not a backup of builds.');
  await expect(rows(page)).toHaveCount(2);
});

test('with nothing saved the page says how to start, and a backup can still be loaded', async ({page}) => {
  await page.goto('/my-builds');
  await expect(main(page)).toContainText('No saved builds yet.');
  await expect(main(page).getByRole('link', {name: 'Start a build'})).toHaveAttribute('href', '/build/start');
  await expect(main(page).getByRole('link', {name: 'Import a build'})).toHaveAttribute('href', '/build/start/import');
  await expect(main(page).getByRole('button', {name: 'Download a backup'})).toBeDisabled();
  await expect(main(page).getByRole('button', {name: 'Load a backup', exact: true})).toBeEnabled();
});

test('the home page leads here from the saved builds', async ({page}) => {
  await save(page, TWO);
  await page.goto('/');
  await page.getByRole('region', {name: 'Your builds'}).getByRole('link', {name: 'Manage and back up'}).click();
  await expect(page).toHaveURL('/my-builds');
});

for (const width of [320, 390, 1280]) test(`nothing scrolls sideways at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  await save(page, [[0, 'A name that is as long as anyone would ever want to write for a build of theirs'], [14, 'My reaper']], 't0');
  await expect(row(page, 'My reaper')).toContainText('781');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  if (width > 999) return;
  const small = await page.locator('main :is(button, a):visible').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
  expect(small).toEqual([]);
});

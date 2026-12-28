import {expect, test, type Page} from '@playwright/test';
import {main, open} from './open';

const row = (page: Page, name: string) => main(page).getByRole('row').filter({has: page.getByRole('rowheader', {name, exact: true})});
/** Saves a ready build under a name of its own. */
const store = (page: Page, id: string, n: number, name: string) => page.evaluate(async ([id, n, name]) => {
  const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
  localStorage.setItem(`build:${id}`, JSON.stringify({at: 5, build: {...await engine.readyBuild(n as number), id, name}}));
}, [id, n, name] as const);

test('from the review to a saved or a ready build', async ({page}) => {
  await open(page, 'review');
  await store(page, 'mine', 19, 'My stalker');
  await store(page, 'test', 0, 'Execution chain');
  await main(page).getByRole('radio', {name: 'Advanced'}).click();
  await main(page).getByRole('link', {name: 'Compare with another build'}).click();
  await expect(page).toHaveURL('/compare');
  await main(page).getByRole('button', {name: 'Choose a build'}).click();
  const window = page.getByRole('dialog', {name: 'Compare with'}), all = window.getByRole('button').filter({hasText: 'DPS'});
  await expect(all.first(), 'the own ones come first').toContainText(/My stalker\s*Your build, 601 DPS/);
  await expect(window.getByRole('status'), 'the open one is not among them').toContainText('66 found');
  await window.getByRole('searchbox', {name: 'Name or class'}).fill('night stalker');
  await expect(all).toHaveText([/Night stalker\s*Vampire/]);
  await all.click();
  await expect(page).toHaveURL('/compare?with=night-stalker');
  await main(page).getByRole('button', {name: 'Compare with another'}).click();
  await all.filter({hasText: 'My stalker'}).click();
  await expect(page).toHaveURL('/compare?with=saved-mine');
  await expect(main(page).getByRole('columnheader', {name: /My stalker/})).toBeVisible();
});

test('two builds side by side, with the better side marked by more than its colour', async ({page}) => {
  await open(page, 'review');
  await page.goto('/compare?with=night-stalker');
  await expect(main(page).getByRole('columnheader')).toHaveText(['', /Execution chain/, /Night stalker/]);
  await expect(row(page, 'DPS').getByRole('cell')).toHaveText([/^764\s*better$/, '601']);
  await expect(row(page, 'DPS').getByRole('cell').first().locator('svg')).toBeVisible();
  await expect(row(page, 'Classes').getByRole('cell').first()).toHaveText('Bloodripper, Berserker');
  await expect(row(page, 'Class points').getByRole('cell').first()).toHaveText('131');
  await expect(row(page, 'Weapon').getByRole('cell').first()).toHaveText('Diamond War Sickle');
  for (const title of ['Damage', 'Ratings', 'What it takes', 'Gear', 'Good at and watch out for', 'Stats that differ']) await expect(main(page).getByRole('rowgroup', {name: title})).toBeVisible();
});

test('both are measured against the same target', async ({page}) => {
  await open(page, 'review');
  await page.goto('/compare?with=night-stalker');
  await expect(row(page, 'DPS')).toContainText('601');
  await expect(row(page, 'DPS on the whole group')).toHaveCount(0);
  await main(page).getByRole('combobox', {name: 'Target'}).selectOption('Boss, 30 armor');
  await expect(row(page, 'DPS')).not.toContainText('764');
  await expect(row(page, 'DPS')).not.toContainText('601');
  await main(page).getByRole('combobox', {name: 'Target'}).selectOption('Group of 5, 5 armor');
  await expect(row(page, 'DPS on the whole group')).toBeVisible();
});

test('without an open build, or with one that is gone, the page says so', async ({page}) => {
  await page.goto('/compare?with=night-stalker');
  await expect(main(page)).toContainText('No build is open to compare.');
  await expect(main(page).getByRole('link', {name: 'Start a build'})).toBeVisible();
  await open(page, 'review');
  await page.goto('/compare?with=saved-gone');
  await expect(main(page)).toContainText('That build is no longer there.');
  await expect(main(page).getByRole('button', {name: 'Choose a build'})).toBeVisible();
});

test('hidden guide builds cannot be compared', async ({page}) => {
  await page.route('**/settings.json', route => route.fulfill({json: {hideGuideBuilds: true, hideGuidePages: true}}));
  await open(page, 'review');
  await page.goto('/compare');
  await main(page).getByRole('button', {name: 'Choose a build'}).click();
  const window = page.getByRole('dialog');
  await window.getByRole('searchbox').fill('hammerfall');
  await expect(window).toContainText('0 found');
});

for (const width of [320, 390, 1280, 1920]) test(`nothing scrolls sideways at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  await open(page, 'review', {n: 14});
  await page.goto('/compare?with=execution-chain');
  await expect(row(page, 'DPS')).toContainText('781');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

import {expect, test, type Page} from '@playwright/test';

const panel = (page: Page) => page.locator('section', {has: page.getByRole('heading', {name: 'The open build'})});
const press = (page: Page, name: string) => panel(page).getByRole('button', {name}).click();
const saved = (page: Page) => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('build:')).length);

test('a build opens, takes a trial, and is still there after a reload', async ({page}) => {
  await page.goto('/dev/ui');
  await expect(panel(page)).toContainText('No build is open.');
  await press(page, 'Open a ready build');
  await expect(panel(page)).toContainText('764 DPS');
  expect(await saved(page)).toBe(0);
  await page.reload();
  await expect(panel(page), 'also when nothing was changed yet').toContainText('764 DPS');

  await press(page, 'Try no skills');
  await expect(panel(page)).toContainText(/trying: no skills.*-\d+ DPS/);
  await press(page, 'Undo');
  await expect(panel(page)).toContainText('764 DPS');
  await page.waitForTimeout(400);
  expect(await saved(page), 'a trial is not saved').toBe(0);

  await press(page, 'Try no skills');
  await press(page, 'Keep it');
  await expect(panel(page)).toContainText('0 skills learned.');
  await page.reload();
  await expect(panel(page)).toContainText('0 skills learned.');
  expect(await saved(page)).toBe(1);
});

test('with storage blocked the build still works and the page says that nothing is saved', async ({page}) => {
  await page.addInitScript(() => {
    for (const kind of ['localStorage', 'sessionStorage']) Object.defineProperty(window, kind, {get() { throw new DOMException('denied', 'SecurityError'); }});
  });
  await page.goto('/dev/ui');
  await press(page, 'Open a ready build');
  await expect(panel(page)).toContainText('764 DPS');
  await press(page, 'Drop a skill');
  await expect(panel(page)).toContainText('This browser blocks storage for this site');
});

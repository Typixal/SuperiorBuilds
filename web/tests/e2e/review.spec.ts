import {expect, test, type Page} from '@playwright/test';
import {dps, main, open, saved} from './open';

const part = (page: Page, name: string | RegExp) => main(page).getByRole('region', {name}), share = (page: Page) => part(page, 'Share this build');
/** Windows gives line breaks back in its own way. */
const copied = (page: Page) => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll('\r\n', '\n'));
const NO_CLIPBOARD = () => Object.defineProperty(navigator, 'clipboard', {value: {writeText: () => Promise.reject(Error('denied'))}});
test.use({permissions: ['clipboard-read', 'clipboard-write']});

test('every part of the build is there', async ({page}) => {
  await open(page, 'review');
  const plays = part(page, 'How it plays');
  await expect(plays.getByRole('meter')).toHaveCount(6);
  await expect(plays.getByRole('meter', {name: 'Toughness'})).toHaveAttribute('aria-valuetext', '2.5 of 5');
  await expect(plays).toContainText('32.5 health, 13 armor, 33% dodge');
  const count = async (name: string, n: number) => expect(part(page, name).getByRole('img')).toHaveCount(n);
  await count('Gear', 17);
  await expect(part(page, 'Gear').getByRole('img', {name: 'Weapon: Diamond War Sickle'})).toBeVisible();
  await count('Bloodripper skills', 14);
  await expect(part(page, 'Berserker skills').getByRole('img', {name: 'Hati, rank 1'}).or(part(page, 'Berserker skills').getByRole('img', {name: /^Hati, rank/}))).toBeVisible();
  await count('Berserker skills', 8);
  await count('Spells', 5);
  await count('Passives', 3);
  await expect(part(page, 'What it costs')).toContainText(/131\s*class points\s*30\s*passive points\s*1\s*Power/);
  await expect(main(page).getByRole('link', {name: 'Back to passives'})).toHaveAttribute('href', '/build/passives');
});

test('the Edit links open the right step, and the right class', async ({page}) => {
  for (const [name, url] of [['Gear', '/build/gear'], ['Spells', '/build/spells'], ['Passives', '/build/passives']] as const) {
    await open(page, 'review');
    await part(page, name).getByRole('link', {name: 'Edit'}).click();
    await expect(page).toHaveURL(url);
  }
  await open(page, 'review');
  await part(page, 'Berserker skills').getByRole('link', {name: 'Edit'}).click();
  await expect(page).toHaveURL('/build/skills');
  await expect(main(page).getByRole('radio', {name: /Berserker/})).toBeChecked();
});

test('warnings show, lead to the place, and block nothing', async ({page}) => {
  await open(page, 'review');
  const fix = part(page, 'Fix these first');
  await expect(fix.getByRole('listitem')).toHaveCount(2);
  await expect(fix).toContainText(/Charm\s*1 Charm slot more than the pack gives\./);
  await fix.getByRole('link', {name: 'Fix Charm'}).click();
  await expect(page).toHaveURL('/build/gear?slot=charm-2');
  await open(page, 'review', {change: "b.curios = b.curios.filter(c => c.slot !== 'spellstone').filter((c, n, all) => c.slot !== 'charm' || all.findIndex(o => o.slot === 'charm') === n)"});
  await expect(fix).toContainText('Nothing to fix.');
});

test('a build with four classes and one with nothing in it', async ({page}) => {
  await open(page, 'review', {n: 14});
  await expect(main(page).getByRole('region', {name: /skills$/})).toHaveCount(4);
  await expect(part(page, 'Vampire skills')).toContainText('None yet');
  await open(page, 'review', {change: 'b.classes = []; b.spells = []; b.passives = []; b.curios = []; for (const g of [b.weapon, b.offhand, ...b.armor]) { g.item = ""; g.parts = null; }'});
  for (const name of ['Gear', 'Spells', 'Passives']) await expect(part(page, name)).toContainText('None yet');
  await expect(part(page, 'Skills')).toContainText('No class yet');
});

test('"Copy for Discord" copies each message in turn', async ({page}) => {
  await open(page, 'review');
  const parts = await page.evaluate(async () => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    return (await engine.exportBuild(JSON.parse(sessionStorage.getItem('sb:open')!).build)).parts;
  });
  expect(parts).toHaveLength(2);
  await share(page).getByRole('button', {name: 'Copy for Discord'}).click();
  await expect(share(page).getByRole('status')).toContainText('Message 1 of 2 is copied. Paste it in Discord, then copy the next one.');
  expect(await copied(page)).toBe(parts[0]);
  await share(page).getByRole('button', {name: 'Copy message 2 of 2'}).click();
  await expect(share(page).getByRole('status')).toContainText('Message 2 of 2 is copied.');
  expect(await copied(page)).toBe(parts[1]);
  await share(page).getByRole('button', {name: 'Copy for Discord'}).click();
  await expect(share(page).getByRole('status')).toContainText('Message 1 of 2');
});

test('"Copy build page link" gives an address that opens the same build', async ({page}) => {
  await open(page, 'review');
  await share(page).getByRole('button', {name: 'Copy build page link'}).click();
  await expect(share(page).getByRole('button', {name: 'Link copied'})).toBeVisible();
  const link = await copied(page);
  expect(link).toMatch(/^http:\/\/localhost:\d+\/shared#SB1-/);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/');
  await page.goto(link);
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Shared build');
  await expect(main(page).getByRole('heading', {name: 'Execution chain'})).toBeVisible();
  await expect(main(page)).toContainText(/764\s*DPS/);
  await main(page).getByRole('button', {name: 'Make my own copy'}).click();
  await expect(page).toHaveURL('/build/review');
  await expect(dps(page)).toHaveText('764');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Execution chain');
});

test('a link that is cut off says so and leads to Import', async ({page}) => {
  for (const [address, text] of [['/shared#SB1-D0V4ZWN1dGlv', 'This build code is damaged.'], ['/shared', 'This address has no build in it.']] as const) {
    await page.goto('/');
    await page.goto(address);
    await expect(main(page)).toContainText(text);
    await expect(main(page).getByRole('link', {name: 'Import a build'})).toHaveAttribute('href', '/build/start/import');
  }
});

test('what is on trial is in the link too', async ({page}) => {
  await open(page, 'passives');
  await main(page).getByRole('list', {name: 'Your passives'}).getByRole('button', {name: 'Remove Lone Alpha'}).click();
  await main(page).getByRole('link', {name: 'Next: review'}).click();
  await expect(part(page, 'Passives').getByRole('img')).toHaveCount(2);
  await share(page).getByRole('button', {name: 'Copy build page link'}).click();
  await expect(share(page).getByRole('button', {name: 'Link copied'})).toBeVisible();
  const link = await copied(page);
  const passives = await page.evaluate(async link => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    return (await engine.importBuild(link)).build.passives.length;
  }, link);
  expect(passives).toBe(2);
});

test('the build code alone can be copied', async ({page}) => {
  await open(page, 'review');
  await share(page).getByRole('button', {name: 'Copy only the build code'}).click();
  await expect(share(page).getByRole('status')).toContainText('The build code is copied.');
  expect(await copied(page)).toMatch(/^SB1-\S+$/);
});

test('where the browser does not allow copying, the text shows to copy by hand', async ({page}) => {
  await page.addInitScript(NO_CLIPBOARD);
  await open(page, 'review');
  await share(page).getByRole('button', {name: 'Copy build page link'}).click();
  const window = page.getByRole('dialog', {name: 'Copy this yourself'});
  await expect(window.getByRole('textbox')).toHaveValue(/\/shared#SB1-/);
  await window.getByRole('button', {name: 'Close'}).click();
  await expect(share(page).getByRole('button', {name: 'Copy build page link'})).toBeFocused();
});

test('"Save build" saves one that has not changed, and says so', async ({page}) => {
  await open(page, 'review');
  await share(page).getByRole('button', {name: 'Save build'}).click();
  await expect(share(page).getByRole('button', {name: 'Saved in this browser'})).toBeVisible();
  expect((await saved(page)).name).toBe('Execution chain');
  await page.reload();
  await expect(share(page).getByRole('button', {name: 'Saved in this browser'})).toBeVisible();
});

for (const width of [320, 390, 1000, 1280, 1440]) test(`nothing scrolls sideways in the review at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  await open(page, 'review', {n: 14});
  await expect(dps(page)).toHaveText('781');
  for (const mode of ['Simple', 'Advanced']) {
    await main(page).getByRole('radio', {name: mode}).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), mode).toBeLessThanOrEqual(width);
  }
  if (width > 999) return;
  const small = await page.locator('main :is(button, input, a, select, [role=radio]):visible').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
  expect(small).toEqual([]);
});

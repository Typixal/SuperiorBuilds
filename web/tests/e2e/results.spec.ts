import {expect, test, type Page} from '@playwright/test';
import {dps, main, open, saved} from './open';

const results = (page: Page) => page.getByRole('region', {name: 'Results'}), menu = (page: Page) => page.getByRole('navigation', {name: 'Build steps'});
const mode = (page: Page, name: string) => main(page).getByRole('radio', {name}).click();
const fold = (page: Page, name: string) => results(page).getByRole('button', {name: new RegExp(`^${name}`)});
const section = (page: Page, name: string) => results(page).getByRole('region', {name, exact: true});
const long = {timeout: 30000};
test.use({viewport: {width: 1440, height: 1000}});

test('the menu starts folded, opens, and stays open', async ({page}) => {
  await open(page, 'class');
  await expect(main(page).getByRole('heading', {level: 1, name: 'Execution chain'})).toBeVisible();
  expect((await menu(page).boundingBox())!.width).toBeLessThan(80);
  await expect(menu(page).getByRole('link')).toHaveText(['1Class', '2Skills', '3Gear', '4Spells', '5Passives', '6Review']);
  await main(page).getByRole('button', {name: 'Open the menu'}).click();
  await expect(menu(page).getByRole('link', {name: /Skills\s*22 learned/})).toBeVisible();
  await expect(main(page).getByRole('button', {name: 'Fold the menu away'})).toBeFocused();
  await page.reload();
  await expect(menu(page).getByRole('link', {name: /Skills\s*22 learned/})).toBeVisible();
  await expect(main(page).getByRole('heading', {level: 1})).toHaveCount(1);
  await main(page).getByRole('button', {name: 'Fold the menu away'}).click();
  await expect(main(page).getByRole('button', {name: 'Open the menu'})).toBeFocused();
  expect((await menu(page).boundingBox())!.width).toBeLessThan(80);
});

test('Advanced shows the panel and no bar on every step, and Simple the bar', async ({page}) => {
  await open(page, 'class');
  await expect(main(page).getByRole('button', {name: 'Full results'})).toBeVisible();
  await expect(results(page).getByRole('button', {name: 'Hide'})).toHaveCount(0);
  await mode(page, 'Advanced');
  for (const name of ['Class', 'Skills', 'Gear', 'Spells', 'Passives', 'Review']) {
    await menu(page).getByRole('link', {name}).click();
    await expect(results(page).getByRole('button', {name: 'Hide'})).toBeVisible();
    await expect(results(page)).toHaveCount(1);
    await expect(main(page).getByRole('button', {name: 'Full results'})).toHaveCount(0);
    await expect(dps(page)).toHaveText('764');
  }
});

test('hiding and opening the results is remembered for each mode', async ({page}) => {
  await open(page, 'class');
  await main(page).getByRole('button', {name: 'Full results'}).click();
  await expect(results(page).getByRole('button', {name: 'Hide'})).toBeFocused();
  await mode(page, 'Advanced');
  await results(page).getByRole('button', {name: 'Hide'}).click();
  await expect(main(page).getByRole('button', {name: 'Full results'})).toBeFocused();
  await page.reload();
  await expect(main(page).getByRole('button', {name: 'Full results'})).toBeVisible();
  await mode(page, 'Simple');
  await expect(results(page).getByRole('button', {name: 'Hide'})).toBeVisible();
});

test('"to fix" leads to what is wrong', async ({page}) => {
  await open(page, 'class');
  await expect(main(page).getByText('1 Charm slot more than the pack gives.')).toHaveCount(0);
  await main(page).getByRole('button', {name: '2 to fix'}).click();
  await expect(fold(page, 'Fix these')).toBeFocused();
  await expect(section(page, 'Fix these')).toContainText('Charm. 1 Charm slot more than the pack gives.');
});

test('every section is there, folds, and stays as it was left', async ({page}) => {
  await open(page, 'class');
  await mode(page, 'Advanced');
  const heads = results(page).getByRole('heading', {level: 3});
  await expect(heads).toHaveText([/^Damage from/, /^Fix these\s*2/, /^What to improve next/, /^Weapon/, /^Staying alive/, /^Count as active/, /^Stacks/, /^How often things happen\s*9/, /^Average stacks\s*5/, /^Ratings/, /^Good at and watch out for/, /^Skills that feed each other\s*7/, /^All stats\s*28/, /^Cost/, /^How to count/, /^What is not counted\s*6/]);
  await expect(fold(page, 'Weapon')).toHaveAttribute('aria-expanded', 'true');
  await expect(fold(page, 'All stats')).toHaveAttribute('aria-expanded', 'false');
  await expect(section(page, 'Damage from')).toContainText(/Diamond War Sickle\s*705\s*92%/);
  await expect(section(page, 'Weapon')).toContainText(/Damage per hit\s*140\s*Hits per second\s*5\s*Critical chance\s*5%\s*Critical damage\s*160%/);
  await expect(section(page, 'Staying alive')).toContainText(/Health\s*32\.5\s*Armor\s*13\s*Dodge\s*33%\s*Healing\s*Life steal 6%/);
  await expect(section(page, 'Ratings').getByRole('meter', {name: 'Toughness'})).toHaveAttribute('aria-valuenow', '2.5');
  await expect(section(page, 'Good at and watch out for')).toContainText('Dodges 33% of hits.');
  await expect(section(page, 'Cost')).toContainText(/Class points\s*131\s*For skills\s*126\s*For classes\s*5\s*Power\s*1\s*Passive points\s*30/);
  await fold(page, 'Weapon').click();
  await fold(page, 'All stats').click();
  await section(page, 'All stats').getByText('Attack damage', {exact: true}).click();
  await expect(section(page, 'All stats')).toContainText(/Necklace of Anguish\s*\+15%/);
  await page.reload();
  await expect(fold(page, 'Weapon')).toHaveAttribute('aria-expanded', 'false');
  await expect(fold(page, 'All stats')).toHaveAttribute('aria-expanded', 'true');
  await results(page).getByRole('button', {name: 'Open everything'}).click();
  await expect(results(page).locator('h3 [aria-expanded=false]')).toHaveCount(0);
  await expect(section(page, 'Skills that feed each other')).toContainText('Bleeding. Started by');
  await expect(section(page, 'What is not counted')).toContainText('Reap (skill)');
  await results(page).getByRole('button', {name: 'Close the long lists'}).click();
  await expect(fold(page, 'All stats')).toHaveAttribute('aria-expanded', 'false');
  await expect(fold(page, 'Weapon')).toHaveAttribute('aria-expanded', 'true');
});

test('the target, conditions, stacks, exploits and rolls change the number', async ({page}) => {
  await open(page, 'class');
  await mode(page, 'Advanced');
  await results(page).getByRole('button', {name: 'Open everything'}).click();
  const target = results(page).getByRole('combobox', {name: 'Target'});
  await target.selectOption({label: 'Boss, 30 armor'});
  await expect(dps(page)).not.toHaveText('764');
  await expect.poll(async () => (await saved(page))?.target.name).toBe('Boss');
  await target.selectOption({label: 'Custom target'});
  await results(page).getByRole('spinbutton', {name: 'How many'}).fill('3');
  await results(page).getByRole('spinbutton', {name: 'How many'}).press('Enter');
  await expect.poll(async () => (await saved(page))?.target).toMatchObject({name: 'Custom target', armor: 30, count: 3});
  await expect(results(page)).toContainText('DPS on the whole group');
  await target.selectOption({label: 'Training dummy'});
  await expect(dps(page)).toHaveText('764');

  await section(page, 'Count as active').getByRole('checkbox', {name: /^During Rage/}).check();
  await expect.poll(async () => (await saved(page))?.switches).toContain('During Rage');
  const lust = section(page, 'Stacks').getByRole('spinbutton', {name: 'Bloodlust'});
  await lust.fill('20');
  await lust.press('Tab');
  await expect.poll(async () => (await saved(page))?.stacks).toEqual({Bloodlust: 20});
  const elixir = section(page, 'Average stacks').getByRole('spinbutton', {name: 'Blood Affinity Elixir'});
  await expect(elixir).toHaveValue('0.3');
  await elixir.fill('2');
  await elixir.press('Enter');
  await section(page, 'Average stacks').getByRole('button', {name: /^Back to the average, 0\.3/}).click();
  await expect(elixir).toHaveValue('0.3');
  await lust.fill('');
  await lust.press('Enter');
  await expect(lust).toHaveValue('0');
  await expect.poll(async () => (await saved(page))?.stacks).toEqual({});

  await section(page, 'How to count').getByRole('checkbox', {name: /^Exploits/}).check();
  await expect.poll(async () => (await saved(page))?.exploits).toBe(true);
  await section(page, 'How to count').getByRole('combobox', {name: 'Affix rolls'}).selectOption('Highest');
  await expect.poll(async () => (await saved(page))?.roll).toBe('high');
});

test('a trial shows before and after, and survives folding the menu, changing the target and changing step', async ({page}) => {
  test.slow();
  await open(page, 'gear?slot=hands-1');
  await mode(page, 'Advanced');
  await main(page).getByRole('group', {name: 'Swaps'}).getByRole('button', {name: /^Elemental Gauntlet/}).click(long);
  await expect(dps(page)).toHaveText('1,137');
  await expect(results(page)).toContainText('+373 with Elemental Gauntlet');
  await expect(section(page, 'Weapon')).toContainText(/Damage per hit\s*140\s*→\s*196/);
  await expect(section(page, 'Weapon')).toContainText(/Critical damage\s*160%/);
  await main(page).getByRole('button', {name: 'Open the menu'}).click();
  await results(page).getByRole('combobox', {name: 'Target'}).selectOption({label: 'Boss, 30 armor'});
  await results(page).getByRole('combobox', {name: 'Target'}).selectOption({label: 'Training dummy'});
  await menu(page).getByRole('link', {name: 'Skills'}).click();
  await expect(results(page)).toContainText('+373 with Elemental Gauntlet');
  await results(page).getByRole('button', {name: 'Undo'}).click();
  await expect(dps(page)).toHaveText('764');
  expect((await saved(page)).curios.some((c: {gear: {item: string}}) => c.gear.item.includes('elemental_gauntlet'))).toBe(false);
});

test('below 1280 the results open over the page', async ({page}) => {
  await page.setViewportSize({width: 1200, height: 900});
  await open(page, 'class');
  await mode(page, 'Advanced');
  await main(page).getByRole('button', {name: 'Full results'}).click();
  const window = page.getByRole('dialog', {name: 'Results'});
  await expect(window.getByRole('button', {name: /^Damage from/})).toBeVisible();
  const box = (await window.boundingBox())!;
  expect(box.x + box.width).toBeGreaterThan(1180);
  await window.getByRole('button', {name: 'Hide'}).click();
  await expect(main(page).getByRole('button', {name: 'Full results'})).toBeFocused();
});

for (const width of [320, 390, 1000, 1024, 1280, 1440, 1920]) test(`nothing overlaps or scrolls sideways at ${width}, with everything open`, async ({page}) => {
  test.slow();
  await page.setViewportSize({width, height: 900});
  await open(page, 'gear?slot=charm-2');
  await mode(page, 'Advanced');
  await expect(dps(page)).toHaveText('764');
  if (width < 1280) await main(page).getByRole('button', {name: 'Results'}).or(main(page).getByRole('button', {name: 'Full results'})).click();
  await page.getByRole('button', {name: 'Open everything'}).click();
  const wide = await page.evaluate(() => [document.documentElement.scrollWidth, ...[...document.querySelectorAll('dialog, [aria-label=Results]')].map(e => e.scrollWidth - e.clientWidth)]);
  expect(wide.shift()).toBeLessThanOrEqual(width);
  expect(Math.max(...wide)).toBeLessThanOrEqual(0);
  if (width < 1280) return;
  const at = async (name: string) => (await main(page).getByRole('region', {name}).boundingBox())!, gear = await at('Equipped gear'), side = await at('Details'), panel = await at('Results');
  expect(gear.x + gear.width).toBeLessThanOrEqual(side.x);
  expect(side.x + side.width).toBeLessThanOrEqual(panel.x);
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('the results are a sheet', async ({page}) => {
    test.slow();
    await open(page, 'class');
    await main(page).getByRole('button', {name: 'Results'}).tap();
    const sheet = page.getByRole('dialog', {name: 'Results'});
    await expect(sheet.getByTestId('dps')).toHaveText('764');
    await sheet.getByRole('link', {name: /^Weapon/}).tap(long);
    await expect(page).toHaveURL('/build/gear?slot=weapon&make=ready');
    await expect(page.getByRole('dialog', {name: 'Results'})).toHaveCount(0);
    await page.getByRole('dialog', {name: 'Weapon', exact: true}).getByRole('button', {name: 'Close'}).tap();
    await main(page).getByRole('button', {name: 'Results'}).tap();
    await sheet.getByRole('button', {name: 'Close'}).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test('the panel says what the last change did, and undo turns it round', async ({page}) => {
  await open(page, 'skills');
  await mode(page, 'Advanced');
  await expect(results(page).getByTestId('dps')).toHaveText('764');
  await expect(results(page)).not.toContainText('from the last change');
  await main(page).getByRole('button', {name: 'Clear skills'}).click();
  await expect(results(page)).toContainText(/-\d+ DPS from the last change/);
  await main(page).getByRole('button', {name: 'Undo', exact: true}).click();
  await expect(results(page)).toContainText(/\+\d+ DPS from the last change/);
});

import {expect, test, type Page} from '@playwright/test';
import {dps, main, open, saved} from './open';

const details = (page: Page) => main(page).getByRole('region', {name: 'Details'}), gear = (page: Page) => main(page).getByRole('region', {name: 'Equipped gear'});
const bar = (page: Page) => main(page).getByRole('region', {name: 'Results'});
const tiles = (page: Page) => page.getByRole('group', {name: 'Swaps'}).getByRole('button'), box = (page: Page) => page.getByRole('region', {name: 'About this item'});
const side = (page: Page, name: string) => main(page).getByRole('group', {name: 'What to show'}).getByRole('button', {name});
const advanced = (page: Page) => main(page).getByRole('radio', {name: 'Advanced'}).click();
// Ranking every place takes a few seconds, more so with other tests beside it.
test.slow();
const long = {timeout: 30000};

test('picking a slot lists swaps by DPS, and trying one changes the results without saving', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=ready');
  await expect(tiles(page).first()).toHaveText(/Ghost Pirat Cutlass\s*\+1,507 DPS\s*Best/, long);
  await main(page).getByRole('button', {name: /^Helmet/}).click();
  await expect(page).toHaveURL('/build/gear?slot=helmet');
  await expect(details(page).getByRole('heading', {name: 'Swaps for Helmet'})).toBeVisible();
  await expect(tiles(page).first()).toHaveText(/Fireblossom Battlemage Helmet\s*\+380/);
  await tiles(page).first().click();
  await expect(tiles(page).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(dps(page)).toHaveText('1,144');
  await expect(bar(page)).toContainText('+380 with Fireblossom Battlemage Helmet');
  await expect(box(page)).toContainText(/DPS\s*764\s*→\s*1,144/);
  await expect(main(page).getByRole('button', {name: /^Helmet/})).toContainText('Fireblossom Battlemage Helmet');
  await box(page).getByRole('button', {name: 'Undo'}).click();
  await expect(dps(page)).toHaveText('764');
  await tiles(page).first().click();
  await bar(page).getByRole('button', {name: 'Undo'}).click();
  await expect(dps(page)).toHaveText('764');
  expect(await saved(page)).toBeUndefined();
});

test('pointing at a tile changes the box and nothing else', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await expect(tiles(page)).toHaveCount(13, long);
  await expect(tiles(page).first()).toHaveText(/Elemental Gauntlet\s*\+373/);
  const height = (await box(page).boundingBox())!.height, at = (await box(page).boundingBox())!.y;
  await tiles(page).nth(1).hover();
  await expect(box(page).getByRole('heading')).not.toHaveText('Elemental Gauntlet');
  await expect(box(page)).toContainText('+236');
  await expect(dps(page)).toHaveText('764');
  expect((await box(page).boundingBox())!.y).toBe(at);
  await bar(page).hover();
  await expect(box(page), 'it keeps the last one').toContainText('+236');
  await tiles(page).first().click();
  await expect(dps(page)).toHaveText('1,137');
  expect(Math.abs((await box(page).boundingBox())!.height - height)).toBeLessThan(2);
  await tiles(page).first().click();
  await expect(dps(page)).toHaveText('764');
});

test('swaps can be searched by name and effect, and nothing found has a way out', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await expect(tiles(page)).toHaveCount(13, long);
  const search = details(page).getByRole('searchbox', {name: 'Name or effect'});
  await search.fill('attack speed');
  await expect(tiles(page)).not.toHaveCount(13);
  const count = await tiles(page).count();
  expect(count).toBeGreaterThan(0);
  for (let n = 0; n < count; n++) {
    await tiles(page).nth(n).hover();
    await expect(box(page)).toContainText(/attack speed/i);
  }
  await search.fill('');
  await details(page).getByRole('button', {name: 'Adds damage'}).click();
  await expect(tiles(page)).toHaveCount(3);
  await search.fill('no such thing');
  await expect(details(page)).toContainText('Nothing that adds damage matches that.');
  await details(page).getByRole('button', {name: 'Show all again'}).click();
  await expect(tiles(page)).toHaveCount(13);
});

test('the arrow keys move through the tiles', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await tiles(page).first().focus(long);
  await page.keyboard.press('ArrowRight');
  await expect(tiles(page).nth(1)).toBeFocused();
  await expect(tiles(page).nth(1)).toHaveCSS('outline-style', 'solid');
  await expect(box(page)).toContainText('+236');
  await page.keyboard.press('ArrowDown');
  await expect(tiles(page).nth(1)).not.toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(tiles(page).nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(tiles(page).last()).toBeFocused();
  await expect(box(page)).toHaveAttribute('aria-live', 'polite');
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(dps(page)).toHaveText('1,137');
});

test('weapons and curios each have their own view', async ({page}) => {
  await open(page, 'gear');
  await expect(side(page, 'Weapons and armor')).toContainText('5 of 6');
  await expect(side(page, 'Curios')).toContainText(/12 of 25\s*\+373/, long);
  await expect(side(page, 'Weapons and armor')).not.toContainText('+');
  await main(page).getByRole('button', {name: /^Helmet/}).click();
  await side(page, 'Curios').click();
  await expect(page, 'the curio with the most to gain').toHaveURL('/build/gear?slot=hands-1');
  await expect(gear(page).getByRole('region', {name: 'Equipped'}).getByRole('button')).toHaveCount(12);
  await expect(gear(page).getByRole('region', {name: 'Empty, can add damage'}).getByRole('button')).toHaveText([/^Spellbook/, /^Talent 1/, /^Talent 2/, /^Familiar trinket/]);
  await gear(page).getByRole('button', {name: 'Show 9 empty slots that add no damage'}).click();
  await expect(gear(page).getByRole('button', {name: /Empty$/})).toHaveCount(13);
  await expect(gear(page).getByRole('button', {name: /^Charm 2/})).toContainText('Extra slot, more than the pack gives');
  await expect(gear(page).getByRole('button', {name: /^Spellstone/})).toContainText('Unlock this slot first');
  await gear(page).getByRole('button', {name: /^Feet/}).click();
  await side(page, 'Weapons and armor').click();
  await expect(page, 'the one that was open last').toHaveURL('/build/gear?slot=helmet');
  await side(page, 'Curios').click();
  await expect(page).toHaveURL('/build/gear?slot=feet');
  await expect(gear(page).getByRole('region', {name: 'Open slot'})).toContainText(/Feet\s*Sturdy Boots/);
});

test('a build with 26 slots shows them all', async ({page}) => {
  await open(page, 'gear?slot=charm-3', {change: "b.curios.push({slot: 'charm', gear: {item: '', parts: null, affixes: [], gems: [], enchants: []}})"});
  await advanced(page);
  await expect(side(page, 'Curios')).toContainText('12 of 26');
  await expect(gear(page).getByRole('button', {name: /^Hide \d+ empty/})).toBeVisible(long);
  await expect(gear(page).locator('button[aria-pressed]'), 'and the two views').toHaveCount(28);
});

test('a trial stays when the view changes, and is kept when another slot is picked', async ({page}) => {
  await open(page, 'gear?slot=helmet');
  await tiles(page).first().click(long);
  await expect(dps(page)).toHaveText('1,144');
  await side(page, 'Curios').click();
  await expect(bar(page)).toContainText('+380 with Fireblossom Battlemage Helmet');
  await side(page, 'Weapons and armor').click();
  await main(page).getByRole('button', {name: /^Boots/}).click();
  await expect(bar(page).getByRole('button', {name: 'Undo'})).toHaveCount(0);
  await expect(dps(page)).toHaveText('1,144');
  await expect.poll(async () => (await saved(page))?.armor[0].item).toContain('fireblossom');
  expect((await saved(page)).armor[0].gems, 'the gems move over').toHaveLength(1);
});

test('items with a doubtful DPS come last and say so', async ({page}) => {
  await open(page, 'gear/browse?slot=weapon&kind=Sword');
  const cards = main(page).getByRole('button', {name: /DPS/});
  await expect(cards.first()).toContainText('Ghost Pirat Cutlass', long);
  await expect(main(page).getByText('Creative Mode only')).toHaveCount(0);
  await main(page).getByRole('searchbox', {name: 'Name, mod or effect'}).fill('glass sword');
  await expect(cards.first()).toContainText(/Glass Sword.*Creative Mode only/);
  await expect(details(page)).toContainText('Creative Mode only. Its own text in the pack says so.');
});

test('the browser filters by kind and mod, shows a table, and leads back to the slot', async ({page}) => {
  await open(page, 'gear?slot=offhand');
  await details(page).getByRole('link', {name: /^Browse all/}).click();
  await expect(page).toHaveURL('/build/gear/browse?slot=offhand');
  await expect(main(page).getByRole('heading', {name: 'Offhand', level: 2})).toBeVisible();
  const count = main(page).getByText(/raises? your DPS/);
  await expect(count).toContainText('703 items', long);
  await main(page).getByRole('group', {name: 'Kind'}).getByRole('button', {name: /^Axe/}).click();
  await expect(count).toContainText('58 items');
  await advanced(page);
  await main(page).getByRole('combobox', {name: 'Mod'}).selectOption('Ice and Fire');
  await expect(count).not.toContainText('58 items');
  await main(page).getByRole('radio', {name: 'Table'}).click();
  await expect(main(page).getByRole('columnheader')).toHaveText(['Name', 'Kind', 'Damage', 'Speed', 'DPS']);
  await page.reload();
  await expect(main(page).getByRole('row').nth(1)).toContainText('Ice and Fire', long);
  await main(page).getByRole('row').nth(2).click();
  await expect(main(page).getByRole('row').nth(2).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
  await main(page).getByRole('searchbox', {name: 'Name, mod or effect'}).fill('no such thing');
  await expect(main(page).getByText('No item fits all of that.')).toBeVisible();
  await main(page).getByRole('button', {name: 'Clear the filters'}).click();
  await expect(count).toContainText('703 items');
  await details(page).getByRole('link', {name: 'Back to gear'}).click();
  await expect(page).toHaveURL('/build/gear?slot=offhand');
  await expect(main(page).getByRole('button', {name: /^Offhand/})).toHaveAttribute('aria-pressed', 'true');
});

test('24 items show at a time', async ({page}) => {
  await open(page, 'gear/browse?slot=ring-2');
  const cards = main(page).getByRole('button', {name: /DPS$|In build$/});
  await expect(cards).toHaveCount(24, long);
  await main(page).getByRole('button', {name: 'Show 24 more'}).click();
  await expect(cards).toHaveCount(48);
  await main(page).getByRole('button', {name: 'Show 14 more'}).click();
  await expect(cards).toHaveCount(62);
});

test('"Add to build" stays when the player goes back or closes the page', async ({page}) => {
  await open(page, 'gear/browse?slot=helmet');
  await details(page).getByRole('button', {name: 'Add to build'}).click(long);
  await expect(dps(page)).toHaveText('1,144');
  await details(page).getByRole('button', {name: 'Take it out'}).click();
  await expect(dps(page)).toHaveText('764');
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(dps(page)).toHaveText('1,144');
  await page.reload();
  await expect(dps(page)).toHaveText('1,144');
  await expect(details(page)).toBeVisible();
  await page.goto('/build/gear?slot=helmet');
  await expect(main(page).getByRole('button', {name: /^Helmet/})).toContainText('Fireblossom Battlemage Helmet');
});

test('a slot can be emptied, and stays there to fill', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await advanced(page);
  await main(page).getByRole('region', {name: 'About Blazing Grips'}).getByRole('button', {name: 'Take off'}).click();
  await expect.poll(async () => (await saved(page))?.curios.find((c: {slot: string}) => c.slot === 'hands').gear.item).toBe('');
  await expect(gear(page).getByRole('region', {name: 'Empty, can add damage'}).getByRole('button', {name: /^Hands 1/})).toHaveAttribute('aria-pressed', 'true');
  await expect(tiles(page).first()).toContainText('Elemental Gauntlet', long);
});

test('what is worn can be taken off in the browser', async ({page}) => {
  await open(page, 'gear/browse?slot=necklace');
  await main(page).getByRole('button', {name: /In build$/}).click(long);
  await details(page).getByRole('button', {name: 'Take off'}).click();
  await expect.poll(async () => (await saved(page))?.curios.find((c: {slot: string}) => c.slot === 'necklace').gear.item).toBe('');
});

for (const width of [1280, 1440, 1920]) test(`Advanced moves nothing that Simple shows at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 960});
  await open(page, 'gear?slot=weapon&make=ready');
  await expect(tiles(page).first()).toBeVisible(long);
  const at = async () => [(await gear(page).boundingBox())!, (await details(page).boundingBox())!] as const, before = await at();
  await advanced(page);
  await expect(details(page).getByRole('region', {name: 'Gems'})).toBeVisible();
  await expect(details(page).getByRole('button', {name: /^Try /}).first()).toBeVisible(long);
  const after = await at();
  expect(after.map(b => b.y)).toEqual(before.map(b => b.y));
  expect(after[0].x).toBe(before[0].x);
  expect(Math.abs(after[0].height - before[0].height)).toBeLessThan(80);
  await details(page).getByRole('region', {name: 'Gems'}).getByRole('button', {name: /^Ballast Gem/}).click();
  expect(Math.abs((await gear(page).boundingBox())!.height - before[0].height), 'with a gem open').toBeLessThan(80);
  const go = (await main(page).getByRole('link', {name: 'Next: spells'}).boundingBox())!;
  expect((await main(page).getByRole('region', {name: 'Enchantments'}).boundingBox())!.y).toBeGreaterThan(go.y + go.height);
});

test('"What to improve next" names the best places and leads to them', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 960});
  await open(page, 'skills');
  await bar(page).getByRole('button', {name: 'Full results'}).click();
  const links = bar(page).getByRole('link');
  await expect(links).toHaveCount(3, long);
  await expect(links.first()).toContainText(/Weapon\s*Ghost Pirat Cutlass\s*\+1,507/);
  await links.last().click();
  await expect(page).toHaveURL('/build/gear?slot=helmet');
});

test('Advanced sets affixes, gems with their rarity, and enchantments', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await advanced(page);
  const affixes = details(page).getByRole('region', {name: /^Affixes/}), gems = details(page).getByRole('region', {name: 'Gems'}), enchants = main(page).getByRole('region', {name: 'Enchantments'});
  await affixes.getByRole('button', {name: /^Try Fierce/}).click(long);
  await expect(bar(page)).toContainText('with Fierce');
  await affixes.getByRole('button', {name: /^Undo Fierce/}).click();
  await expect(dps(page)).toHaveText('764');
  await affixes.getByRole('button', {name: /^Try Fierce/}).click();

  await gems.getByRole('button', {name: 'Add a gem'}).click();
  const window = page.getByRole('dialog');
  await window.getByRole('combobox', {name: 'Rarity'}).selectOption('Epic');
  await window.getByRole('button').filter({hasText: /[+±]\d/}).first().click(long);
  await gems.getByRole('button', {name: /Epic$/}).click();
  await expect(gems.getByRole('combobox')).toHaveValue('epic');
  await gems.getByRole('combobox').selectOption('Ancient');
  const hands = async () => (await saved(page))?.curios.find((c: {slot: string}) => c.slot === 'hands').gear;
  await expect.poll(async () => (await hands())?.gems[0].rarity).toBe('ancient');
  expect((await hands()).affixes, 'the affix on trial was kept').toHaveLength(1);
  await gems.getByRole('button', {name: /^Remove/}).click();
  await expect(gems).toContainText('No gems in this item.');

  await enchants.getByRole('button', {name: 'Add an enchantment'}).click();
  await window.getByRole('searchbox').fill('unbreaking');
  await window.getByRole('button', {name: /^Unbreaking/}).first().click();
  await enchants.getByRole('button', {name: 'Unbreaking: less'}).click();
  await expect.poll(async () => (await hands())?.enchants[0]).toMatchObject({id: 'minecraft:unbreaking', level: 7});
});

test('Advanced adds and removes curio slots', async ({page}) => {
  await open(page, 'gear?slot=ring-1');
  await expect(gear(page).getByRole('button', {name: 'Add a slot'})).toHaveCount(0);
  await advanced(page);
  const rings = async () => (await saved(page))?.curios.filter((c: {slot: string}) => c.slot === 'ring').length;
  await gear(page).getByRole('button', {name: 'Add a slot'}).click();
  const window = page.getByRole('dialog', {name: 'Add a curio slot'});
  await expect(window.getByRole('button', {name: /You have/}).first()).toContainText(/Ring\s*You have 2, the pack gives 2/);
  await window.getByRole('button', {name: /You have/}).first().click();
  await expect(page).toHaveURL('/build/gear?slot=ring-3');
  await expect(gear(page).getByRole('region', {name: 'Open slot'})).toContainText(/Ring 3\s*Empty/);
  await expect.poll(rings).toBe(3);
  await gear(page).getByRole('button', {name: /^Ring 1/}).click();
  await gear(page).getByRole('button', {name: 'Remove this slot'}).click();
  await expect.poll(rings).toBe(2);
  await expect(page).toHaveURL('/build/gear?slot=ring-1');
  await expect(gear(page).getByRole('button', {name: /^Ring 1/}), 'the one that was second').toContainText('Ring of Grudged');
});

for (const width of [1000, 1100, 1250, 1280, 1366, 1440]) test(`no name breaks within a word at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 800});
  await open(page, 'gear');
  await expect(main(page).getByRole('button', {name: /^Helmet.*DPS/})).toBeVisible(long);
  // A word that breaks lies in two boxes.
  const broken = await main(page).getByRole('region', {name: 'Equipped gear'}).evaluate(box => {
    const found: string[] = [], walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode()) for (const word of node.textContent!.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
      if (new Set([...range.getClientRects()].map(r => Math.round(r.top))).size > 1) found.push(word[0]);
    }
    return found;
  });
  expect(broken).toEqual([]);
});

for (const width of [320, 390, 1000, 1440]) test(`nothing scrolls sideways in the gear step at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  for (const step of ['gear', 'gear/browse?slot=weapon']) {
    await open(page, step, {n: 14});
    await expect(dps(page)).toHaveText('781');
    await expect(main(page).getByRole('button', {name: step === 'gear' ? /^Weapon .*DPS/ : /DPS$/}).first()).toBeVisible(long);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width > 999) continue;
    if (step === 'gear') await main(page).getByRole('button', {name: /^Weapon /}).click();
    const small = await page.locator('main :is(button, input, a, select, [role=radio]):visible').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
    expect(small).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('swaps open as a sheet, where the first tap shows and the second tries', async ({page}) => {
    await open(page, 'gear');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await main(page).getByRole('button', {name: /^Helmet/}).tap();
    const sheet = page.getByRole('dialog', {name: 'Swaps for Helmet'});
    await sheet.getByRole('button', {name: /^Legionnaire Commander Helmet/}).tap(long);
    await expect(box(page).getByRole('heading')).toHaveText('Legionnaire Commander Helmet');
    await sheet.getByRole('button', {name: /^Fireblossom/}).tap();
    await expect(box(page).getByRole('heading')).toHaveText('Fireblossom Battlemage Helmet');
    await page.waitForTimeout(300);
    await expect(sheet.getByTestId('dps')).toHaveText('764');
    await sheet.getByRole('button', {name: /^Fireblossom/}).tap();
    await expect(sheet.getByTestId('dps')).toHaveText('1,144');
    await sheet.getByRole('region', {name: 'Results'}).getByRole('button', {name: 'Undo'}).tap();
    await expect(sheet.getByTestId('dps')).toHaveText('764');
    await box(page).getByRole('button', {name: 'Try it'}).tap();
    await expect(sheet.getByTestId('dps')).toHaveText('1,144');
    await sheet.getByRole('button', {name: 'Close'}).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
  test('an item of the browser opens as a sheet', async ({page}) => {
    await open(page, 'gear/browse?slot=helmet');
    await expect(main(page).getByRole('heading', {level: 1, name: 'Helmets'})).toBeVisible();
    await main(page).getByRole('button', {name: /^Fireblossom Battlemage Helmet/}).tap(long);
    await page.getByRole('dialog').getByRole('button', {name: 'Add to build'}).tap();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(dps(page)).toHaveText('1,144');
    await main(page).getByRole('link', {name: 'Back to gear'}).tap();
    await expect(main(page).getByRole('button', {name: /^Helmet/})).toHaveAttribute('aria-pressed', 'true');
  });
});

test('the browser also finds items by what they do, those with the word in their name first', async ({page}) => {
  await open(page, 'gear/browse?slot=ring-1');
  const count = main(page).getByText(/raises? your DPS/), cards = main(page).getByRole('button', {name: /DPS/});
  await expect(count).toBeVisible(long);
  await main(page).getByRole('searchbox', {name: 'Name, mod or effect'}).fill('cooldown');
  await expect(count).not.toContainText(/^0 items/);
  await cards.first().click();
  await expect(details(page)).toContainText(/cooldown/i);
});

test('Advanced can also show affixes that do not fit, and order them by name', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=ready');
  await advanced(page);
  await details(page).getByRole('region', {name: /^Affixes/}).getByRole('button', {name: 'Add an affix'}).click();
  const window = page.getByRole('dialog'), count = window.getByRole('status'), all = window.getByRole('list').getByRole('button');
  await expect(count).toContainText(/found/, long);
  const some = parseInt(await count.innerText());
  await window.getByRole('checkbox', {name: 'Only what fits'}).uncheck();
  await expect(count).not.toContainText(`${some} found`);
  await window.getByRole('combobox', {name: 'Order'}).selectOption('By name');
  const names = (await all.locator('b').allInnerTexts());
  expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b)));
  await expect(all.filter({hasText: 'Does not fit'}).first()).toBeVisible();
});

test('an affix by keyboard alone', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await advanced(page);
  await details(page).getByRole('region', {name: /^Affixes/}).getByRole('button', {name: 'Add an affix'}).press('Enter');
  const window = page.getByRole('dialog'), rows = window.getByRole('list').getByRole('button');
  await expect(rows.first()).toBeVisible(long);
  await expect(window.getByRole('searchbox')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(rows.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(window.getByRole('searchbox')).toBeFocused();
  await page.keyboard.type('fierce');
  await expect(rows.first()).toContainText('Fierce');
  await page.keyboard.press('Enter');
  await expect(window).toHaveCount(0);
  await expect.poll(async () => (await saved(page))?.curios.find((c: {slot: string}) => c.slot === 'hands').gear.affixes.length).toBe(1);
});

test('a slot says how many gems, affixes and enchantments are on the item', async ({page}) => {
  await open(page, 'gear', {change: "b.armor[3].enchants = [{id: 'minecraft:unbreaking', level: 3}]"});
  await expect(main(page).getByRole('button', {name: /^Boots/})).toHaveAttribute('title', /1 enchantment$/);
});

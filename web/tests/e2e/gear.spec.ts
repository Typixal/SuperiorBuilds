import {expect, test, type Page} from '@playwright/test';

/** Opens the build "Execution chain" in the gear step, as if the tab had it open before. */
async function open(page: Page, step = 'gear', change = '', n = 0) {
  await page.goto('/no/such/page');
  await page.evaluate(async ([change, n]) => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    const b = {...await engine.readyBuild(n as number), id: 'test'};
    new Function('b', change as string)(b);
    sessionStorage.setItem('sb:open', JSON.stringify({build: b}));
  }, [change, n] as const);
  await page.goto(`/build/${step}`);
}
const main = (page: Page) => page.getByRole('main'), details = (page: Page) => main(page).getByRole('region', {name: 'Details'});
const bar = (page: Page) => main(page).getByRole('region', {name: 'Results'}), dps = (page: Page) => bar(page).getByTestId('dps');
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('build:test') ?? 'null')?.build);
const swaps = (page: Page) => details(page).getByRole('button', {name: /Try it|Undo/});
const advanced = (page: Page) => main(page).getByRole('radio', {name: 'Advanced'}).click();
// Ranking every place takes a few seconds, more so with other tests beside it.
test.slow();
const long = {timeout: 30000};

test('picking a slot lists swaps by DPS, and trying one changes the result bar without saving', async ({page}) => {
  await open(page);
  await expect(swaps(page).first()).toContainText(/Ghost Pirat Cutlass\s*Best/, long);
  await main(page).getByRole('button', {name: /^Helmet/}).click();
  await expect(page).toHaveURL('/build/gear?slot=helmet');
  await expect(details(page).getByRole('heading', {name: 'Best swaps for Helmet'})).toBeVisible();
  await expect(swaps(page)).toHaveText([/Fireblossom Battlemage Helmet.*\+380 DPS.*Try it/, /Mutant Wither Skeleton Skull.*\+42/, /Legionnaire Commander Helmet.*\+22/], long);
  await swaps(page).first().click();
  await expect(swaps(page).first()).toHaveAttribute('aria-pressed', 'true');
  await expect(dps(page)).toHaveText('1,144');
  await expect(bar(page)).toContainText('+380 with Fireblossom Battlemage Helmet');
  await expect(details(page).getByRole('region', {name: 'With Fireblossom Battlemage Helmet'}).getByRole('row', {name: /^DPS/})).toContainText(/764.*1,144/);
  await expect(main(page).getByRole('button', {name: /^Helmet/})).toContainText('Fireblossom Battlemage Helmet');
  await swaps(page).first().click();
  await expect(dps(page)).toHaveText('764');
  await swaps(page).first().click();
  await bar(page).getByRole('button', {name: 'Undo'}).click();
  await expect(dps(page)).toHaveText('764');
  expect(await saved(page)).toBeUndefined();
});

test('going on to another slot keeps the swap', async ({page}) => {
  await open(page, 'gear?slot=helmet');
  await swaps(page).first().click(long);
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
  await expect(main(page).getByText('Probably too high')).toHaveCount(0);
  await main(page).getByRole('searchbox', {name: 'Name or mod'}).fill('enigma');
  await expect(cards.first()).toContainText(/Enigma.*Probably too high/);
  await expect(details(page)).toContainText('DPS is probably too high. The pack data has no attack speed for this weapon');
});

test('the browser filters by kind and mod, shows a table, and leads back to the slot', async ({page}) => {
  await open(page, 'gear?slot=offhand');
  await details(page).getByRole('link', {name: 'Browse all items for this slot'}).click();
  await expect(page).toHaveURL('/build/gear/browse?slot=offhand');
  await expect(main(page).getByRole('heading', {name: 'Offhand', level: 2})).toBeVisible();
  const count = main(page).getByText(/raises? your DPS/);
  await expect(count).toContainText('766 items', long);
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
  await main(page).getByRole('searchbox', {name: 'Name or mod'}).fill('no such thing');
  await expect(main(page).getByText('No item fits all of that.')).toBeVisible();
  await main(page).getByRole('button', {name: 'Clear the filters'}).click();
  await expect(count).toContainText('766 items');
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

test('a slot can be emptied, and empty curio slots are there to fill', async ({page}) => {
  await open(page, 'gear?slot=hands-1');
  await advanced(page);
  await main(page).getByRole('region', {name: 'About Blazing Grips'}).getByRole('button', {name: 'Take off'}).click();
  await expect.poll(async () => (await saved(page))?.curios.find((c: {slot: string}) => c.slot === 'hands').gear.item).toBe('');
  await main(page).getByRole('button', {name: '13 empty curio slots'}).click();
  await page.getByRole('dialog').getByRole('button', {name: /^Spellbook/}).click();
  await expect(page).toHaveURL('/build/gear?slot=spellbook');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(main(page).getByRole('button', {name: 'Spellbook: empty'})).toHaveAttribute('aria-pressed', 'true');
  await expect(swaps(page).first()).toBeVisible(long);
});

test('what is worn can be taken off in the browser', async ({page}) => {
  await open(page, 'gear/browse?slot=necklace');
  await main(page).getByRole('button', {name: /In build$/}).click(long);
  await details(page).getByRole('button', {name: 'Take off'}).click();
  await expect.poll(async () => (await saved(page))?.curios.find((c: {slot: string}) => c.slot === 'necklace').gear.item).toBe('');
});

test('Advanced moves nothing that Simple shows', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 960});
  await open(page);
  await expect(swaps(page).first()).toBeVisible(long);
  const gear = main(page).getByRole('region', {name: 'Equipped gear'}), next = main(page).getByRole('link', {name: 'Next: spells'});
  const at = async () => [(await gear.boundingBox())!, (await next.boundingBox())!] as const, [before] = await at();
  await advanced(page);
  await expect(details(page).getByRole('region', {name: 'Gems'})).toBeVisible();
  await expect(details(page).getByRole('button', {name: /^Try /}).first()).toBeVisible(long);
  const [after, go] = await at();
  expect(after.y).toBe(before.y);
  expect(Math.abs(after.height - before.height)).toBeLessThan(80);
  await details(page).getByRole('region', {name: 'Gems'}).getByRole('button', {name: /^Ballast Gem/}).click();
  expect(Math.abs((await gear.boundingBox())!.height - before.height), 'with a gem open').toBeLessThan(80);
  expect((await main(page).getByRole('region', {name: 'Weapon parts'}).boundingBox())!.y).toBeGreaterThan(go.y + go.height);
});

test('"What to improve next" names the best places and leads to them', async ({page}) => {
  await open(page, 'skills');
  await bar(page).getByRole('button', {name: 'Full results'}).click();
  const links = bar(page).getByRole('link');
  await expect(links).toHaveCount(3, long);
  await expect(links.first()).toContainText(/Weapon Ghost Pirat Cutlass\s*\+1,507/);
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

test('Advanced edits the parts of a weapon and their material', async ({page}) => {
  await open(page);
  await advanced(page);
  const parts = main(page).getByRole('region', {name: 'Weapon parts'}), window = page.getByRole('dialog');
  await parts.getByRole('button', {name: 'One material for all'}).click();
  await window.getByRole('searchbox').fill('iron ingot');
  if (!await window.getByRole('button', {name: /^Iron/}).count()) await window.getByRole('searchbox').fill('iron');
  await window.getByRole('button', {name: /^Iron/}).first().click(long);
  await expect(main(page).getByRole('button', {name: /^Weapon/})).toContainText('Iron War Sickle');
  await parts.getByRole('button', {name: /^Base/}).click();
  await expect(window.getByRole('heading', {name: 'Choose: Base'})).toBeVisible();
  await window.getByRole('button', {name: 'Close'}).click();
  await expect.poll(async () => JSON.stringify((await saved(page))?.weapon.parts)).not.toContain('diamond');
});

test('weapons made of parts are in the browser, in any material', async ({page}) => {
  await open(page, 'gear/browse?slot=weapon&kind=Made%20of%20parts');
  await expect(main(page).getByText('63 weapons')).toContainText('raise', long);
  await main(page).getByRole('combobox', {name: 'Made of'}).selectOption('iron');
  await main(page).getByRole('searchbox', {name: 'Name or mod'}).fill('iron katana');
  await details(page).getByRole('button', {name: 'Add to build'}).click(long);
  await details(page).getByRole('link', {name: 'Back to gear'}).click();
  await expect(main(page).getByRole('button', {name: /^Weapon/})).toContainText('Iron Katana');
});

test('Advanced adds and removes curio slots', async ({page}) => {
  await open(page, 'gear?slot=ring-1');
  await advanced(page);
  const kinds = main(page).getByRole('region', {name: 'Curio slots', exact: true});
  await kinds.getByRole('button', {name: 'Ring slots: more'}).click();
  await expect(kinds.getByRole('listitem').filter({hasText: /^Ring/})).toContainText('1 more than the pack gives');
  await expect.poll(async () => (await saved(page))?.curios.filter((c: {slot: string}) => c.slot === 'ring').length).toBe(3);
  await kinds.getByRole('button', {name: 'Ring slots: less'}).click();
  await expect.poll(async () => (await saved(page))?.curios.filter((c: {slot: string}) => c.slot === 'ring').length).toBe(2);
  await kinds.getByRole('combobox').selectOption('Curio');
  await expect.poll(async () => (await saved(page))?.curios.some((c: {slot: string}) => c.slot === 'curio')).toBe(true);
});

for (const width of [1000, 1100, 1250, 1280, 1366, 1440]) test(`no name breaks within a word at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 800});
  await open(page);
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
    await open(page, step, '', 14);
    await expect(dps(page)).toHaveText('781');
    await expect(main(page).getByRole('button', {name: step === 'gear' ? /^Weapon.*DPS/ : /DPS$/}).first()).toBeVisible(long);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width > 999) continue;
    if (step === 'gear') await main(page).getByRole('button', {name: /^Weapon/}).click();
    const small = await page.locator('main :is(button, input, a, select, [role=radio]):visible').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
    expect(small).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('swaps open as a sheet with the result bar', async ({page}) => {
    await open(page);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await main(page).getByRole('button', {name: /^Helmet/}).tap();
    const sheet = page.getByRole('dialog', {name: 'Deathmantle Hood'});
    await sheet.getByRole('button', {name: /Fireblossom.*Try it/}).tap(long);
    const tried = page.getByRole('dialog', {name: 'Fireblossom Battlemage Helmet'});
    await expect(tried.getByTestId('dps')).toHaveText('1,144');
    await tried.getByRole('region', {name: 'Results'}).getByRole('button', {name: 'Undo'}).tap();
    await expect(sheet.getByTestId('dps')).toHaveText('764');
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

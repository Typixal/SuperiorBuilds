import {expect, test, type Page} from '@playwright/test';
import {dps, main, open, saved} from './open';

const details = (page: Page) => main(page).getByRole('region', {name: 'Details'}), bar = (page: Page) => main(page).getByRole('region', {name: 'Results'});
const place = (page: Page, name: string) => main(page).getByRole('button', {name: new RegExp(`^${name} `)});
const side = (page: Page, name: string) => page.getByRole('group', {name: 'Kind of weapon'}).getByRole('button', {name});
const step = (page: Page, name: string) => page.getByRole('group', {name: 'Weapon steps'}).getByRole('button', {name: new RegExp(`^${name}`)});
const list = (page: Page, name: string) => page.getByRole('group', {name, exact: true}).getByRole('button'), box = (page: Page) => page.getByRole('region', {name: 'About this weapon'});
/** One material by its whole name, since there is also a Netherite Sheet. */
const stuff = (page: Page, name: string) => page.getByRole('group', {name: 'Materials'}).getByRole('button', {name: new RegExp(`^${name}($| [^a-zA-Z]| On now| Chosen)`)});
const tiles = (page: Page) => page.getByRole('group', {name: 'Swaps'}).getByRole('button');
const advanced = (page: Page) => main(page).getByRole('radio', {name: 'Advanced'}).click();
const EMPTY = 'b.weapon.parts = null', ITEM = "b.weapon.parts = null; b.weapon.item = 'minecraft:diamond_sword'";
test.slow();
const long = {timeout: 30000};

// Part 1

test('an empty weapon slot asks what to add, with a modular weapon first', async ({page}) => {
  await open(page, 'gear', {change: EMPTY});
  await expect(details(page).getByRole('heading', {name: 'Add a weapon'})).toBeVisible();
  await expect(details(page).getByRole('button')).toHaveText([/^Make a modular weapon/, /^Choose a ready-made weapon/, /^Diamond War Sickle/, /^Diamond Throwing Axe/], long);
  await expect(details(page).getByRole('heading', {name: 'Or start with your class weapon'})).toBeVisible();
  await expect(details(page).getByRole('button', {name: /^Make a modular weapon/})).toContainText(/\d+ of the \d+ ready builds use one/);
  await expect(details(page).getByRole('button', {name: /^Make a modular weapon/})).toContainText('63 kinds');
  await expect(details(page).getByRole('button', {name: /^Choose a ready-made weapon/})).toContainText('677 finished weapons');
  await expect(side(page, 'Modular')).toHaveCount(0);
  await expect(tiles(page)).toHaveCount(0);
  await expect(details(page).getByRole('button', {name: /^Diamond War Sickle/})).toContainText(/Weapon of Bloodripper\s*\+635/, long);
  await expect(details(page).getByRole('button', {name: /^Diamond Throwing Axe/})).toContainText(/Weapon of Berserker\s*\+715/);
});

test('the line about the ready builds is counted from them', async ({page}) => {
  await page.route('**/data/builds.json', async route => {
    const all = await (await route.fetch()).json();
    await route.fulfill({json: all.slice(0, 5)});
  });
  await open(page, 'gear', {change: EMPTY});
  await expect(details(page).getByRole('button', {name: /^Make a modular weapon/})).toContainText('of the 5 ready builds use one');
});

test('the class weapon goes on at once and opens the shapes', async ({page}) => {
  await open(page, 'gear', {change: EMPTY});
  await details(page).getByRole('button', {name: /^Diamond War Sickle/}).click();
  await expect(dps(page)).toHaveText('764');
  await expect(page).toHaveURL('/build/gear?slot=weapon&make=shape');
  await expect(step(page, 'Shape')).toContainText('War Sickle');
  await expect(bar(page)).toContainText('+635 with Diamond War Sickle');
});

test('without a class there is no row for class weapons', async ({page}) => {
  await open(page, 'gear', {change: `${EMPTY}; b.classes = []`});
  await expect(details(page).getByRole('button', {name: /^Choose a ready-made weapon/})).toBeVisible();
  await expect(details(page).getByText('Or start with your class weapon')).toHaveCount(0);
});

test('the old way in at the bottom is gone', async ({page}) => {
  for (const change of ['', EMPTY, ITEM]) {
    await open(page, 'gear', {change});
    await advanced(page);
    await expect(details(page).getByRole('region', {name: 'Gems'})).toBeVisible();
    await expect(main(page).getByRole('region', {name: 'Weapon parts'})).toHaveCount(0);
    await expect(main(page).getByText('made of parts')).toHaveCount(0);
  }
});

// Part 2

test('the slot opens on the side that fits what is in it, and looking at the other changes nothing', async ({page}) => {
  await open(page, 'gear');
  await expect(side(page, 'Modular')).toHaveAttribute('aria-pressed', 'true');
  await expect(details(page).getByRole('heading', {name: 'Weapon', exact: true})).toBeVisible();
  await expect(step(page, 'Shape')).toHaveAttribute('aria-pressed', 'true');
  await side(page, 'Ready-made').click();
  await expect(page).toHaveURL('/build/gear?slot=weapon&make=ready');
  await expect(tiles(page).first()).toContainText('Ghost Pirat Cutlass', long);
  await expect(dps(page)).toHaveText('764');
  await expect(bar(page).getByRole('button', {name: 'Undo'})).toHaveCount(0);
  await page.reload();
  await expect(side(page, 'Ready-made')).toHaveAttribute('aria-pressed', 'true');
  await place(page, 'Helmet').click();
  await expect(side(page, 'Modular')).toHaveCount(0);
  await place(page, 'Weapon').click();
  await expect(side(page, 'Modular'), 'again what fits the weapon').toHaveAttribute('aria-pressed', 'true');

  await open(page, 'gear', {change: ITEM});
  await expect(side(page, 'Ready-made')).toHaveAttribute('aria-pressed', 'true');
});

test('no modular weapon is left among the ready-made ones, nor in the browser', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=ready');
  await expect(tiles(page)).toHaveCount(36, long);
  await details(page).getByRole('searchbox').fill('repeater crossbow');
  await expect(tiles(page).filter({hasText: 'Diamond'})).toHaveCount(0);
  await details(page).getByRole('link', {name: 'Browse all 677'}).click();
  await expect(main(page).getByText('677 weapons')).toBeVisible(long);
  await expect(main(page).getByRole('group', {name: 'Kind'})).not.toContainText('Made of parts');
});

test('an empty offhand opens on its list and has the same switch', async ({page}) => {
  await open(page, 'gear?slot=offhand');
  await expect(side(page, 'Shields and items')).toHaveAttribute('aria-pressed', 'true');
  await expect(tiles(page).first()).toBeVisible(long);
  await side(page, 'Modular').click();
  await expect(step(page, 'Parts')).toBeDisabled();
  await list(page, 'Shapes').filter({hasText: 'War Sickle'}).click();
  await expect(place(page, 'Offhand')).toContainText('Diamond War Sickle');
  await expect(box(page)).toContainText('Normal Guard');
});

test('"What to improve next" opens the side where the swap is', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 960});
  await open(page, 'skills');
  await bar(page).getByRole('button', {name: 'Full results'}).click();
  await bar(page).getByRole('link', {name: /Ghost Pirat Cutlass/}).click(long);
  await expect(page).toHaveURL('/build/gear?slot=weapon&make=ready');
  await expect(tiles(page).first()).toContainText('Ghost Pirat Cutlass');
});

// Part 3

test('a shape goes on at once, keeps the material and the parts, and the numbers follow', async ({page}) => {
  await open(page, 'gear', {change: "b.weapon.parts.slots['1'] = {id: 'pommel_cross', material: 'diamond', slots: {}}"});
  await expect(dps(page)).toHaveText('890');
  const own = list(page, 'For your classes');
  await expect(own.filter({hasText: 'War Sickle'})).toContainText(/One hand\. Bloodripper\s*On now/);
  await expect(own.filter({hasText: 'Throwing Axe'})).toContainText(/[+±-][\d,]+/, long);
  const katana = list(page, 'Shapes').filter({hasText: 'Katana'}), gain = parseInt((await katana.innerText()).match(/[+-][\d,]+/)![0].replace(',', ''));
  await katana.hover();
  await expect(box(page)).toContainText('Diamond Katana');
  await expect(box(page)).toContainText('Normal Guard, Cross Pommel');
  await expect(box(page)).toContainText(/DPS\s*890\s*→/);
  await expect(dps(page), 'pointing changes nothing').toHaveText('890');
  await katana.click();
  await expect(katana).toContainText('On now');
  await expect(dps(page)).toHaveText(Math.round(890 + gain).toLocaleString('en-US').replace(/\d$/, '') + String(890 + gain).at(-1));
  await expect(place(page, 'Weapon')).toContainText('Diamond Katana');
  await expect(step(page, 'Parts')).toContainText('2 of 3');
});

test('shapes are found by name and class and filtered by kind, and nothing found has a way out', async ({page}) => {
  await open(page, 'gear');
  const find = details(page).getByRole('searchbox', {name: 'Shape or class'}), kind = details(page).getByRole('combobox', {name: 'Kind'}), shapes = list(page, 'Shapes');
  await expect(shapes).toHaveCount(63);
  await find.fill('kensei');
  await expect(shapes).toHaveText([/^Katana/]);
  await kind.selectOption('Guns');
  await expect(details(page)).toContainText('No shape matches.');
  await details(page).getByRole('button', {name: 'Show all again'}).click();
  await expect(shapes).toHaveCount(63);
  await kind.selectOption('Whips and hooks');
  await expect(shapes).toHaveCount(2);
});

test('the class that this site hides is not named, but its weapon stays', async ({page}) => {
  await open(page, 'gear', {change: "b.classes.push({id: 'paladin', skills: {}, picks: [], mastery: []})"});
  await expect(list(page, 'Shapes').filter({hasText: 'Greatsword'})).toHaveText(/Greatsword\s*Two hands/);
  await expect(list(page, 'For your classes')).toHaveCount(2);
  await expect(details(page)).not.toContainText('Paladin');
});

test('the material of the whole weapon, best first, with only those of the game if wanted', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=material');
  const materials = list(page, 'Materials');
  await expect(materials.first()).toHaveText(/Charged Auric Ingot\s*\+1,825 DPS\s*Best/, long);
  await expect(stuff(page, 'Diamond')).toContainText('On now');
  await expect(materials.filter({hasText: 'Magma'}).first()).toBeAttached();
  await details(page).getByRole('button', {name: 'Basic Minecraft only'}).click();
  await expect(materials.first()).toContainText(/Netherite\s*\+76/);
  await expect(materials.filter({hasText: 'Auric'})).toHaveCount(0);
  await materials.first().hover();
  await expect(box(page)).toContainText('Netherite: hardness 7.5, density 4, flexibility 2.');
  await expect(box(page)).toContainText(/DPS\s*764\s*→\s*841/);
  await materials.first().click();
  await expect(dps(page)).toHaveText('841');
  await expect(step(page, 'Material')).toContainText('Netherite');
  await expect(bar(page)).toContainText('+76 with Netherite War Sickle');
});

test('a material can be chosen before the shape', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=material', {change: EMPTY});
  await stuff(page, 'Netherite').click();
  await expect(dps(page), 'there is no weapon yet').toHaveText('129');
  await expect(step(page, 'Material')).toContainText('Netherite');
  await box(page).getByRole('button', {name: 'Next: shape'}).click();
  await list(page, 'Shapes').filter({hasText: 'War Sickle'}).click();
  await expect(dps(page)).toHaveText('841');
});

test('parts: 764, with a Cross Pommel 890, in netherite 1,005, and back one choice at a time', async ({page}) => {
  await open(page, 'gear');
  await expect(dps(page)).toHaveText('764');
  await expect(step(page, 'Parts')).toContainText('1 of 3');
  await step(page, 'Parts').click();
  await expect(page).toHaveURL('/build/gear?slot=weapon&make=parts');
  await expect(page.getByRole('group', {name: 'Weapon parts'}).getByRole('heading')).toHaveText([/^Guard/, /^Pommel/, /^Grip/]);
  await expect(list(page, 'Guard').first()).toHaveText(/Winged Guard\s*×1\.85 attack speed\s*\+615 DPS/, long);
  await expect(list(page, 'Guard').filter({hasText: 'Normal Guard'})).toContainText('On now');
  await expect(list(page, 'Guard')).toHaveCount(10);
  await expect(list(page, 'Guard').filter({hasText: 'None'})).toHaveCount(0);
  await expect(list(page, 'Pommel').last()).toContainText(/None.*On now/s);
  await expect(list(page, 'Grip').first()).toContainText('No stats listed');
  const cross = list(page, 'Pommel').first();
  await expect(cross).toContainText(/Cross Pommel.*\+126/s);
  await cross.hover();
  await expect(box(page)).toContainText('Normal Guard, Cross Pommel');
  await expect(box(page)).toContainText(/DPS\s*764\s*→\s*890/);
  await cross.click();
  await expect(dps(page)).toHaveText('890');
  await expect(bar(page)).toContainText('+126 with Cross Pommel');
  await expect(list(page, 'Pommel').last()).toContainText('-126');
  await step(page, 'Material').click();
  await stuff(page, 'Netherite').click();
  await expect(dps(page)).toHaveText('1,005');
  await expect(box(page)).toContainText('167.2');
  await expect(box(page)).toContainText('5.57');
  const undo = bar(page).getByRole('button', {name: 'Undo'});
  await undo.click();
  await expect(dps(page)).toHaveText('890');
  await undo.click();
  await expect(dps(page)).toHaveText('764');
  await expect(undo).toHaveCount(0);
});

test('export and import give the same weapon back', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=parts');
  await list(page, 'Pommel').filter({hasText: 'Cross Pommel'}).click(long);
  await step(page, 'Material').click();
  await stuff(page, 'Netherite').click(long);
  await expect(dps(page)).toHaveText('1,005');
  await place(page, 'Boots').click();
  await expect.poll(async () => (await saved(page))?.weapon.parts.material).toBe('netherite');
  const same = await page.evaluate(async () => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`), {build} = JSON.parse(localStorage.getItem('build:test')!);
    const back = await engine.importBuild((await engine.exportBuild(build)).code);
    return JSON.stringify(back.build.weapon) === JSON.stringify(build.weapon) && back.skipped.length === 0;
  });
  expect(same).toBe(true);
});

test('Advanced gives each part a material of its own', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=parts', {change: "b.weapon.parts.slots['1'] = {id: 'pommel_cross', material: 'diamond', slots: {}}"});
  await expect(page.getByRole('combobox', {name: /^Material of this part/})).toHaveCount(0);
  await advanced(page);
  const pommel = page.getByRole('combobox', {name: 'Material of this part: Pommel'});
  await expect(pommel).toHaveValue('');
  await expect(page.getByRole('combobox', {name: /^Material of this part/}), 'an empty place has none, and the handle and the blade come after the others').toHaveCount(4);
  await pommel.selectOption('netherite');
  await expect(bar(page)).toContainText('with Netherite Cross Pommel');
  await expect(place(page, 'Weapon'), 'the weapon keeps its name').toContainText('Diamond War Sickle');
  await expect(pommel).toHaveValue('netherite');
  await place(page, 'Boots').click();
  await expect.poll(async () => (await saved(page))?.weapon.parts.slots['1'].material).toBe('netherite');
  expect((await saved(page)).weapon.parts.slots['0'].material).toBe('diamond');
});

test('Advanced also gives the handle and the blade a material of their own, below what Simple shows', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=parts');
  await advanced(page);
  const own = (name: string) => page.getByRole('combobox', {name: `Material of this part: ${name}`});
  await expect(own('Balanced Handle')).toHaveValue('');
  await expect(own('Balanced Handle').locator('option', {hasText: 'Netherite, +5'})).toHaveCount(1, long);
  expect((await own('Balanced Handle').boundingBox())!.y).toBeGreaterThan((await page.getByRole('group', {name: 'Grip', exact: true}).boundingBox())!.y);
  await own('Balanced Handle').selectOption('netherite');
  await expect(bar(page)).toContainText('with Netherite Balanced Handle');
  await expect(bar(page).getByTestId('dps')).toHaveText('770');
  await expect(place(page, 'Weapon')).toContainText('Diamond War Sickle');
  await own('War Sickle').selectOption('iron');
  await expect(place(page, 'Weapon'), 'the blade gives the name').toContainText('Iron War Sickle');
  await expect(own('Balanced Handle')).toHaveValue('netherite');
  await place(page, 'Boots').click();
  await expect.poll(async () => { const p = (await saved(page))?.weapon.parts; return p && [p.material, p.slots['0'].material, p.slots['0'].slots['0'].material]; }).toEqual(['netherite', 'diamond', 'iron']);
});

test('a shape without other parts says so', async ({page}) => {
  await open(page, 'gear');
  await list(page, 'Shapes').filter({hasText: 'Knuckles'}).click();
  await expect(step(page, 'Parts')).toContainText('None');
  await step(page, 'Parts').click();
  await expect(details(page)).toContainText('This shape has no parts to choose.');
});

test('gems and affixes stay with every choice', async ({page}) => {
  await open(page, 'gear');
  await list(page, 'Shapes').filter({hasText: 'Cutlass'}).click();
  await place(page, 'Helmet').click();
  await expect.poll(async () => (await saved(page))?.weapon.parts.slots['0'].slots['0'].id).toBe('cutlass');
  expect((await saved(page)).weapon.gems).toHaveLength(3);
});

// Part 5

test('by keyboard, from an empty slot to a finished modular weapon', async ({page}) => {
  await open(page, 'gear', {change: EMPTY});
  await details(page).getByRole('button', {name: /^Make a modular weapon/}).focus();
  await page.keyboard.press('Enter');
  await expect(step(page, 'Shape'), 'the focus moves on').toBeFocused();
  await details(page).getByRole('searchbox', {name: 'Shape or class'}).focus();
  await page.keyboard.type('sickle');
  await list(page, 'Shapes').first().focus();
  await expect(list(page, 'Shapes')).toHaveCount(2);
  await page.keyboard.press('End');
  if (!/War/.test(await page.evaluate(() => document.activeElement!.textContent!))) await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(dps(page)).toHaveText('764');
  await box(page).getByRole('button', {name: 'Next: material'}).focus();
  await page.keyboard.press('Enter');
  await expect(step(page, 'Material')).toBeFocused();
  await expect(list(page, 'Materials').first()).toContainText('Charged Auric Ingot', long);
  await list(page, 'Materials').filter({hasText: 'On now'}).focus();
  await page.keyboard.press('Home');
  await expect(list(page, 'Materials').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dps(page)).toHaveText('2,590');
  await box(page).getByRole('button', {name: 'Next: parts'}).focus();
  await page.keyboard.press('Enter');
  await expect(step(page, 'Parts')).toBeFocused();
  await expect(list(page, 'Guard').first()).toContainText('+', long);
  await list(page, 'Guard').filter({hasText: 'On now'}).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await expect(list(page, 'Guard').first()).toContainText('On now');
  await expect(place(page, 'Weapon')).toContainText('Charged Auric Ingot War Sickle');
});

test('Advanced moves nothing in the shapes, and nothing in the box has to scroll sideways', async ({page}) => {
  for (const width of [1280, 1440, 1920]) {
    await page.setViewportSize({width, height: 960});
    await open(page, 'gear');
    await expect(list(page, 'For your classes').filter({hasText: 'Throwing Axe'})).toContainText('+80', long);
    const at = async () => Promise.all([side(page, 'Modular'), step(page, 'Shape'), list(page, 'Shapes').first(), box(page)].map(async l => (await l.boundingBox())!.y)), before = await at();
    await advanced(page);
    await expect(details(page).getByRole('region', {name: 'Gems'})).toBeVisible();
    expect(await at(), String(width)).toEqual(before);
    await main(page).getByRole('radio', {name: 'Simple'}).click();
  }
});

for (const width of [320, 390, 1000, 1280]) test(`nothing in the modular steps is cut off or too small at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  for (const [make, change] of [['', EMPTY], ['shape', ''], ['material', ''], ['parts', '']]) {
    await open(page, `gear?slot=weapon${make && `&make=${make}`}`, {change});
    if (width < 1000 && !make) await place(page, 'Weapon').click();
    await expect(make ? box(page) : page.getByRole('button', {name: /^Make a modular weapon/})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const bad = await page.locator('main :is(button, input, a, select):visible').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 39.5 || e.scrollWidth > e.clientWidth + 1).map(e => e.outerHTML.slice(0, 120)));
    expect(bad, make).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('from an empty slot to a finished modular weapon, and all the way back', async ({page}) => {
    await open(page, 'gear', {change: EMPTY});
    await place(page, 'Weapon').tap();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toHaveAccessibleName('Add a weapon');
    await sheet.getByRole('button', {name: /^Make a modular weapon/}).tap();
    await expect(sheet).toHaveAccessibleName('Weapon');
    await list(page, 'Shapes').filter({hasText: 'War Sickle'}).tap();
    await expect(sheet.getByTestId('dps'), 'the first tap puts it on').toHaveText('764');
    await box(page).getByRole('button', {name: 'Next: material'}).tap();
    await stuff(page, 'Netherite').tap(long);
    await expect(sheet.getByTestId('dps')).toHaveText('841');
    await box(page).getByRole('button', {name: 'Next: parts'}).tap();
    await list(page, 'Pommel').filter({hasText: 'Cross Pommel'}).tap(long);
    await expect(sheet.getByTestId('dps')).toHaveText('1,005');
    const undo = sheet.getByRole('region', {name: 'Results'}).getByRole('button', {name: 'Undo'});
    for (const left of ['841', '764', '129']) {
      await undo.tap();
      await expect(sheet.getByTestId('dps')).toHaveText(left);
    }
    await expect(undo).toHaveCount(0);
    await sheet.getByRole('button', {name: 'Close'}).tap();
    await expect(sheet).toHaveCount(0);
  });
});

test('the way on stays above the results at 1440 by 1040, on every side of the slot', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 1040});
  for (const make of ['shape', 'material', 'parts', 'ready']) {
    await open(page, `gear?slot=weapon&make=${make}`);
    await expect(make === 'ready' ? tiles(page).first() : page.getByRole('group', {name: 'Weapon steps'})).toBeVisible(long);
    const go = (await main(page).getByRole('link', {name: 'Next: spells'}).boundingBox())!;
    expect(go.y + go.height, make).toBeLessThanOrEqual((await bar(page).boundingBox())!.y);
  }
});

test('scrolling under a still mouse does not change the box', async ({page}) => {
  for (const [make, one, about] of [['ready', tiles(page).first(), 'About this item'], ['shape', list(page, 'Shapes').first(), 'About this weapon']] as const) {
    await open(page, `gear?slot=weapon&make=${make}`);
    await expect(one).toContainText(/\+\d/, long);
    await one.hover();
    const heading = page.getByRole('region', {name: about}).getByRole('heading'), name = (await heading.textContent())!;
    await page.mouse.wheel(0, 130);
    await expect.poll(async () => (await one.boundingBox())!.y, 'it scrolls').toBeLessThan(200 + 130);
    await page.waitForTimeout(400);
    await expect(heading, make).toHaveText(name);
  }
});

test('Advanced also has the other handles, below what Simple shows, and the blade stays', async ({page}) => {
  await open(page, 'gear?slot=weapon&make=parts');
  await expect(list(page, 'Grip').first()).toBeVisible();
  await expect(page.getByRole('group', {name: 'Handle', exact: true})).toHaveCount(0);
  await advanced(page);
  const handles = list(page, 'Handle');
  await expect(handles).toHaveCount(7);
  await expect(handles.filter({hasText: 'Balanced Handle'})).toContainText('On now');
  await expect(handles.filter({hasText: 'Short Handle'})).toContainText('+128', long);
  expect((await handles.first().boundingBox())!.y).toBeGreaterThan((await page.getByRole('group', {name: 'Grip', exact: true}).boundingBox())!.y);
  await handles.filter({hasText: 'Short Handle'}).click();
  await expect(bar(page)).toContainText('with Short Handle');
  await expect(dps(page)).toHaveText('893');
  await expect(place(page, 'Weapon')).toContainText('Diamond War Sickle');
  await expect(box(page)).toContainText('Short Handle');
  await bar(page).getByRole('button', {name: 'Undo'}).click();
  await expect(dps(page)).toHaveText('764');
  await expect(handles.filter({hasText: 'Balanced Handle'})).toContainText('On now');
});

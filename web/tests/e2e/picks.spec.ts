import {expect, test, type Page} from '@playwright/test';
import {dps, main, open, saved} from './open';

const results = (page: Page) => main(page).getByRole('region', {name: 'Results'}), details = (page: Page) => main(page).getByRole('region', {name: 'Details'});
const own = (page: Page, of = 'spells') => main(page).getByRole('list', {name: `Your ${of}`}).locator('> li');
const card = (page: Page, name: string, of = 'spells') => own(page, of).filter({has: page.getByRole('heading', {name, exact: true})});
const tiles = (page: Page, of = 'Spells') => page.getByRole('group', {name: `${of} to add`}).getByRole('button'), box = (page: Page, of = 'spell') => page.getByRole('region', {name: `About this ${of}`});
const advanced = (page: Page) => main(page).getByRole('radio', {name: 'Advanced'}).click();
test.slow();
const long = {timeout: 30000};

test('your spells show their level, cooldown, mana and DPS', async ({page}) => {
  await open(page, 'spells');
  await expect(own(page)).toHaveCount(5);
  await expect(card(page, 'Blood Slash')).toContainText(/healing for 15% of damage done\.\s*Level 5 of 5\s*Cooldown 10s\s*Mana 45\s*3\.1\s*DPS/);
  await expect(card(page, 'Blood Needles')).toContainText(/19\.1\s*DPS/);
  await expect(card(page, 'Blood Step')).toContainText('Utility');
  await expect(card(page, 'Blood Step')).not.toContainText('DPS');
});

test('the best spells to add show as tiles, without those that cannot be ranked', async ({page}) => {
  await open(page, 'spells');
  await expect(details(page).getByRole('heading', {name: 'Most damage to add'})).toBeVisible();
  await expect(tiles(page).first()).toHaveText(/Summon Mini-Plaguebringer\s*\+93 DPS\s*Best/, long);
  await expect(tiles(page)).toHaveCount(36);
  await expect(details(page).getByRole('link', {name: 'Browse all 847'})).toHaveAttribute('href', '/build/spells/browse');
  await expect(box(page)).toContainText(/Summon Mini-Plaguebringer\s*Lightning, Remnants Of A Cruel World/);
  await expect(box(page)).toContainText(/180s cooldown\s*175 mana at level 8/);
  await details(page).getByRole('searchbox', {name: 'Name or effect'}).fill('echoing blood strikes');
  await expect(tiles(page)).toHaveCount(0);
  await expect(details(page)).toContainText('“Browse all” also has those with no DPS.');
});

test('a spell can be tried, dropped and kept, and then the next one', async ({page}) => {
  await open(page, 'spells');
  await tiles(page).filter({hasText: 'Solar Chorus'}).click(long);
  await expect(results(page)).toContainText('+87 with Solar Chorus');
  await expect(dps(page)).toHaveText('851');
  await expect(card(page, 'Solar Chorus')).toContainText('On trial');
  expect(await saved(page)).toBeUndefined();
  await card(page, 'Solar Chorus').getByRole('button', {name: 'Undo'}).click();
  await expect(own(page)).toHaveCount(5);
  await expect(dps(page)).toHaveText('764');

  await tiles(page).filter({hasText: 'Fossilized Fury'}).click();
  await tiles(page).filter({hasText: 'Solar Chorus'}).click();
  await expect(own(page), 'the next one takes the place of the last').toHaveCount(6);
  await card(page, 'Solar Chorus').getByRole('button', {name: 'Keep'}).click();
  await expect(card(page, 'Solar Chorus')).not.toContainText('On trial');
  await expect(card(page, 'Solar Chorus').getByRole('button', {name: 'Remove'})).toBeFocused();
  await expect.poll(async () => (await saved(page))?.spells.length).toBe(6);
  await expect(tiles(page).filter({hasText: 'Solar Chorus'}), 'it is in the build now').toHaveCount(0, long);
  await tiles(page).filter({hasText: 'Fossilized Fury'}).click(long);
  await expect(own(page)).toHaveCount(7);
});

test('removing a spell can be put back, and stays with the next change', async ({page}) => {
  await open(page, 'spells');
  await card(page, 'Blood Needles').getByRole('button', {name: 'Remove'}).click();
  await expect(results(page)).toContainText('with Blood Needles removed');
  await expect(dps(page)).not.toHaveText('764');
  await expect(card(page, 'Blood Needles'), 'it still says what it did').toContainText(/19\.1\s*DPS/);
  await card(page, 'Blood Needles').getByRole('button', {name: 'Put back'}).click();
  await expect(dps(page)).toHaveText('764');
  await card(page, 'Blood Needles').getByRole('button', {name: 'Remove'}).click();
  await card(page, 'Devour').getByRole('button', {name: 'Remove'}).click();
  await expect(own(page)).toHaveCount(4);
  await expect.poll(async () => (await saved(page))?.spells.length, 'the first is gone for good').toBe(4);
  await main(page).getByRole('link', {name: 'Next: passives'}).click();
  await main(page).getByRole('link', {name: 'Back'}).click();
  await expect(card(page, 'Devour').getByRole('button', {name: 'Put back'})).toBeVisible();
  await expect(results(page), 'still on trial after another step').toContainText('with Devour removed');
});

test('the same spell twice can be removed one at a time', async ({page}) => {
  await open(page, 'spells', {change: 'b.spells.push({...b.spells[0], level: 2})'});
  await expect(card(page, 'Blood Slash')).toHaveCount(2);
  await card(page, 'Blood Slash').first().getByRole('button', {name: 'Remove'}).click();
  await expect(main(page).getByRole('button', {name: 'Put back'})).toHaveCount(1);
  await card(page, 'Devour').getByRole('button', {name: 'Remove'}).click();
  await expect(card(page, 'Blood Slash')).toContainText('Level 2 of 5');
});

test('Advanced sets the level and how many hits land', async ({page}) => {
  await open(page, 'spells');
  const panel = main(page).getByRole('region', {name: 'Levels and hits'});
  await expect(panel).toHaveCount(0);
  await advanced(page);
  await expect(panel.getByRole('listitem').filter({hasText: 'Blood Needles'})).toContainText('5 hits, 185 per cast, 6 casts a minute');
  await panel.getByRole('button', {name: 'Blood Needles: less'}).click();
  await expect(card(page, 'Blood Needles')).toContainText('Level 9 of 10');
  const hits = panel.getByRole('spinbutton', {name: 'Hits of Blood Needles that land'});
  await hits.fill('0.5');
  await hits.press('Enter');
  await expect.poll(async () => (await saved(page))?.spells[3]).toEqual({id: 'irons_spellbooks:blood_needles', level: 9, hits: 0.5});
  await expect(dps(page)).not.toHaveText('764');
});

test('your passives show what each adds, what it costs, and the points in all', async ({page}) => {
  await open(page, 'passives');
  await expect(own(page, 'passives')).toHaveCount(3);
  await expect(main(page)).toContainText('30 passive points used on keystones and notables');
  await expect(card(page, 'Lone Alpha', 'passives')).toContainText(/60% more melee and non-spell projectile damage\. 60% more Spell Power.*Beastmaster keystone\s*Costs 10 points\s*\+287\s*DPS/);
  await expect(card(page, 'Crimson Covenant', 'passives')).toContainText('+370');
  await expect(card(page, 'Reckless Assault', 'passives')).toContainText('+298');
});

test('a passive can be tried, kept, changed and removed', async ({page}) => {
  // High enough that nothing scrolls, since another tile would then come under the pointer.
  await page.setViewportSize({width: 1440, height: 1100});
  await open(page, 'passives');
  await expect(details(page).getByRole('heading', {name: 'Best for this build'})).toBeVisible();
  await expect(tiles(page, 'Passives').first()).toHaveText(/Vampiric Oath\s*\+296 DPS\s*Best/, long);
  await tiles(page, 'Passives').first().click();
  await expect(dps(page)).toHaveText('1,061');
  await expect(main(page)).toContainText('40 passive points used');
  await box(page, 'passive').getByRole('button', {name: 'Undo'}).click();
  await expect(main(page)).toContainText('30 passive points used');

  await tiles(page, 'Passives').filter({hasText: 'Applied Force'}).click();
  await expect(box(page, 'passive')).toContainText('Pick one: 10% Attack Damage or 15% Mining Speed.');
  await card(page, 'Applied Force', 'passives').getByRole('button', {name: 'Keep'}).click();
  const now = await dps(page).textContent();
  await card(page, 'Applied Force', 'passives').getByRole('combobox', {name: 'Applied Force gives'}).selectOption('15% Mining Speed');
  await expect(dps(page)).not.toHaveText(now!);
  await expect.poll(async () => (await saved(page))?.passives.at(-1)).toEqual({code: 'mining_force__endpoint__applied_force', choice: 1});
  await card(page, 'Applied Force', 'passives').getByRole('button', {name: 'Remove'}).click();
  await expect(main(page)).toContainText('30 passive points used');
  await expect(dps(page)).toHaveText('764');
  await expect(card(page, 'Applied Force', 'passives').getByRole('button', {name: 'Put back'})).toBeVisible();
});

test('a passive that the pack does not allow with another says so', async ({page}) => {
  await open(page, 'passives');
  await details(page).getByRole('searchbox').fill('steady reprisal');
  await expect(tiles(page, 'Passives')).toHaveText(/Steady Reprisal\s*Conflict/, long);
  await expect(box(page, 'passive')).toContainText('Cannot be taken with Reckless Assault.');
  await tiles(page, 'Passives').first().click();
  await expect(results(page), 'nothing is blocked').toContainText('3 to fix');
});

test('Advanced adds the small nodes on the way', async ({page}) => {
  await open(page, 'passives');
  await advanced(page);
  const small = main(page).getByRole('region', {name: 'Small nodes on the way'});
  await small.getByRole('searchbox', {name: 'Name'}).fill('attack damage');
  await small.getByRole('combobox', {name: 'Tree'}).selectOption('Vanguard');
  const more = small.getByRole('button', {name: /Attack Damage.*: more$/}).first(), name = (await more.getAttribute('aria-label'))!;
  await more.click();
  await more.click();
  await expect(dps(page)).not.toHaveText('764');
  await expect.poll(async () => Object.values((await saved(page))?.small ?? {})).toEqual([2]);
  await small.getByRole('searchbox', {name: 'Name'}).fill('');
  await small.getByRole('combobox', {name: 'Tree'}).selectOption('Any tree');
  await expect(small.getByRole('listitem').first(), 'those in the build come first').toContainText(name.replace(': more', ''));
  await small.getByRole('button', {name: name.replace('more', 'less')}).click();
  await small.getByRole('button', {name: name.replace('more', 'less')}).click();
  await expect.poll(async () => (await saved(page))?.small).toEqual({});
  await expect(dps(page)).toHaveText('764');
});

test('an empty list says how to go on', async ({page}) => {
  for (const [step, text] of [['spells', 'No spells yet.'], ['passives', 'No passives yet.']] as const) {
    await open(page, step, {change: 'b.spells = []; b.passives = []'});
    await expect(main(page).getByText(text)).toBeVisible();
    await expect(tiles(page, step === 'spells' ? 'Spells' : 'Passives').first()).toBeVisible(long);
  }
});

test('all spells are in the browser, with school and mod, and more than one can be added', async ({page}) => {
  await open(page, 'spells');
  await details(page).getByRole('link', {name: /^Browse all/}).click();
  await expect(page).toHaveURL('/build/spells/browse');
  await expect(main(page).getByRole('heading', {name: 'Spells', level: 2})).toBeVisible();
  const count = main(page).getByText(/^\d+ spells?/), schools = main(page).getByRole('group', {name: 'School'});
  await expect(count).toContainText(/847 spells, \d+ raise your DPS\./, long);
  await expect(main(page).getByRole('button', {name: /DPS$/}).first()).toContainText('Summon Mini-Plaguebringer');
  await schools.getByRole('button', {name: /^Blood/}).click();
  await expect(count).toContainText('61 spells');
  await main(page).getByRole('button', {name: /^Devour.*In build/}).click();
  await expect(details(page).getByRole('button', {name: 'Take out'})).toBeVisible();
  await advanced(page);
  await main(page).getByRole('combobox', {name: 'Cast'}).selectOption('Instant');
  await main(page).getByRole('combobox', {name: 'Mod'}).selectOption('SomakeSpells');
  await main(page).getByRole('radio', {name: 'Table'}).click();
  await expect(main(page).getByRole('columnheader')).toHaveText(['Name', 'School', 'Cooldown', 'Mana', 'DPS']);
  await expect(main(page).getByRole('row').nth(1)).toContainText(/Bloodmark.*Blood.*18s.*34.*\+19/);
  await main(page).getByRole('row').nth(1).click();
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(results(page)).toContainText('+19 with Bloodmark');
  await main(page).getByRole('searchbox', {name: 'Name, school or effect'}).fill('no such thing');
  await expect(main(page).getByText('No spell fits all of that.')).toBeVisible();
  await main(page).getByRole('button', {name: 'Clear the filters'}).click();
  await main(page).getByRole('radio', {name: 'Cards'}).click();
  await main(page).getByRole('searchbox', {name: 'Name, school or effect'}).fill('blood rush');
  await main(page).getByRole('button', {name: /^Blood Rush/}).click();
  await expect(details(page)).toContainText('This spell deals no damage itself.');
  await main(page).getByRole('searchbox', {name: 'Name, school or effect'}).fill('');
  await main(page).getByRole('button', {name: /^Solar Chorus/}).click(long);
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect.poll(async () => (await saved(page))?.spells.length, 'the first one is kept').toBe(6);
  await details(page).getByRole('link', {name: 'Back to spells'}).click();
  await expect(page).toHaveURL('/build/spells');
  await expect(own(page)).toHaveCount(7);
});

test('a spell without a cooldown is in the browser, last and not ranked, and can be added', async ({page}) => {
  await open(page, 'spells/browse');
  await expect(main(page).getByText(/^\d+ spells?/)).toContainText('raise your DPS', long);
  await main(page).getByRole('searchbox', {name: 'Name, school or effect'}).fill('echoing blood strikes');
  await expect(main(page).getByRole('button', {name: /^Echoing Blood Strikes/})).toHaveText(/^Echoing Blood Strikes\s*Blood, .*Not ranked$/);
  await expect(details(page)).toContainText('Not ranked. The pack data has no cooldown for this spell, so nobody can say how much damage it adds.');
  await main(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(results(page)).toContainText('with Echoing Blood Strikes');
  await expect(details(page).getByRole('button', {name: 'Take it out'})).toBeVisible();
});

test('all passives are in the browser, by tree', async ({page}) => {
  await open(page, 'passives/browse');
  const count = main(page).getByText(/^\d+ passives?/);
  await expect(count).toContainText('677 passives', long);
  await main(page).getByRole('group', {name: 'Tree'}).getByRole('button', {name: /^Warlock/}).click();
  await expect(count).toContainText('235 passives');
  await main(page).getByRole('searchbox', {name: 'Name or effect'}).fill('repeats it after');
  await main(page).getByRole('button', {name: /^Spell Echo/}).click();
  await main(page).getByRole('radio', {name: 'Table'}).click();
  await expect(main(page).getByRole('columnheader')).toHaveText(['Name', 'What it does', 'Points', 'DPS']);
  await main(page).getByRole('button', {name: 'Add to build'}).click();
  await details(page).getByRole('link', {name: 'Back to passives'}).click();
  await expect(card(page, 'Spell Echo', 'passives')).toBeVisible();
});

for (const step of ['spells', 'passives'] as const) for (const width of [1280, 1440, 1920]) test(`Advanced moves nothing that Simple shows in ${step} at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 960});
  await open(page, step);
  const grid = tiles(page, step === 'spells' ? 'Spells' : 'Passives'), first = own(page, step).first();
  await expect(grid.first()).toBeVisible(long);
  const at = async () => [(await first.boundingBox())!, (await details(page).boundingBox())!, (await grid.first().boundingBox())!], before = await at();
  await advanced(page);
  const below = main(page).getByRole('region', {name: step === 'spells' ? 'Levels and hits' : 'Small nodes on the way'});
  await expect(below).toBeVisible();
  await expect(grid.first()).toBeVisible();
  const after = await at(), go = (await main(page).getByRole('link', {name: /^Next: /}).boundingBox())!;
  expect(after.map(b => b.y)).toEqual(before.map(b => b.y));
  expect(after[0]!.x).toBe(before[0]!.x);
  expect(after[1]!.x, 'still beside each other').toBeGreaterThan(after[0]!.x + after[0]!.width);
  expect((await below.boundingBox())!.y).toBeGreaterThan(go.y + go.height);
});

for (const [n, width] of [[14, 1280], [14, 1440], [0, 1280]] as const) test(`the title row stays one line in Advanced at ${width} with build ${n}`, async ({page}) => {
  await page.setViewportSize({width, height: 960});
  for (const step of ['gear', 'passives', 'review']) {
    await open(page, step, {n});
    const share = main(page).getByRole('link', {name: 'Share', exact: true}), before = (await share.boundingBox())!.y;
    await advanced(page);
    expect(Math.abs((await share.boundingBox())!.y - before), step).toBeLessThan(2);
  }
});

for (const width of [320, 390, 1000, 1280, 1440]) test(`nothing scrolls sideways in spells and passives at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  for (const step of ['spells', 'passives', 'spells/browse', 'passives/browse']) {
    await open(page, step, {n: 14});
    await expect(dps(page)).toHaveText('781');
    if (step.includes('browse')) await expect(main(page).getByRole('button', {name: /DPS$/}).first()).toBeVisible(long);
    else await advanced(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), step).toBeLessThanOrEqual(width);
    if (width > 999) continue;
    const small = await page.locator('main :is(button, input, a, select, [role=radio]):visible').evaluateAll(all => all.filter(e => e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
    expect(small, step).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  for (const width of [320, 360, 390]) test(`the name of the step has room at ${width}`, async ({page}) => {
    await page.setViewportSize({width, height: 844});
    for (const step of ['passives', 'review']) {
      await open(page, step);
      const jump = main(page).getByRole('button', {name: /Step \d of 6/});
      expect(await jump.evaluate(e => e.scrollWidth - e.clientWidth), step).toBeLessThanOrEqual(0);
    }
  });
  test('what to add opens as a sheet', async ({page}) => {
    await open(page, 'spells');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await main(page).getByRole('button', {name: 'Add a spell'}).tap();
    const sheet = page.getByRole('dialog', {name: 'Most damage to add'});
    await sheet.getByRole('button', {name: /^Solar Chorus/}).tap(long);
    await expect(box(page).getByRole('heading')).toHaveText('Solar Chorus');
    await expect(sheet.getByTestId('dps'), 'the first tap only shows it').toHaveText('764');
    await box(page).getByRole('button', {name: 'Try it'}).tap();
    await expect(sheet.getByTestId('dps')).toHaveText('851');
    await sheet.getByRole('button', {name: 'Close'}).tap();
    await card(page, 'Solar Chorus').getByRole('button', {name: 'Keep'}).tap();
    await expect.poll(async () => (await saved(page))?.spells.length).toBe(6);
  });
  test('a passive of the browser opens as a sheet', async ({page}) => {
    await open(page, 'passives/browse');
    await expect(main(page).getByRole('heading', {level: 1, name: 'Passives'})).toBeVisible();
    await main(page).getByRole('button', {name: /^Vampiric Oath/}).tap(long);
    await page.getByRole('dialog').getByRole('button', {name: 'Add to build'}).tap();
    await expect(dps(page)).toHaveText('1,061');
    await main(page).getByRole('link', {name: 'Back to passives'}).tap();
    await expect(card(page, 'Vampiric Oath', 'passives')).toBeVisible();
  });
});

test('the browser also finds spells by what they do', async ({page}) => {
  await open(page, 'spells/browse');
  await main(page).getByRole('searchbox', {name: 'Name, school or effect'}).fill('teleport');
  await expect(main(page).getByRole('status').first()).not.toContainText(/^0 spells/, {timeout: 30000});
});

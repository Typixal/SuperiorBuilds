import {expect, test, type Page} from '@playwright/test';
import {dps, main, open} from './open';

const TYPES = {
  items: ['Items', '1,960'], spells: ['Spells', '847'], passives: ['Passives', '677'], skills: ['Skills', '334'], gems: ['Gems', '73'], affixes: ['Affixes', '100'],
  enchantments: ['Enchants', '224'], materials: ['Materials', '330'], multipliers: ['Damage multipliers', '91'], beams: ['Greater Beams', '12'],
} as const;
const count = (page: Page) => main(page).getByRole('status').first();
const cards = (page: Page) => main(page).getByRole('region', {name: 'Results'}).getByRole('button', {name: /^(?!Show)/});
const details = (page: Page) => main(page).getByRole('complementary', {name: 'Details'});
const compare = (page: Page) => main(page).getByRole('region', {name: 'Compare'});
const query = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);
const search = (page: Page) => main(page).getByRole('searchbox');
/** Opens "Execution chain", then a page of the database. */
async function withBuild(page: Page, path: string, more = {}) {
  await open(page, 'review', more);
  await expect(dps(page).first()).toBeVisible();
  await page.goto(`/database/${path}`);
  // Trying all items takes about two seconds, and several times that while other tests run.
  await expect(main(page).getByRole('region', {name: 'Results'})).toBeVisible({timeout: 20000});
}

test('the first page has a card for each of the ten kinds, and leads to the search', async ({page}) => {
  await page.goto('/database');
  await expect(main(page)).toContainText('Everything in the pack, and what it adds to your build.');
  for (const [type, [name, n]] of Object.entries(TYPES)) await expect(main(page).getByRole('link', {name: new RegExp(`^${n}\\s*${name}`)})).toHaveAttribute('href', `/database/${type}`);
  await main(page).getByRole('link', {name: 'Search everything by name, school, class or mod'}).click();
  await expect(page).toHaveURL('/search');
});

// The kind, a filter with what is left, a sorting with what comes first.
const CASES: [type: keyof typeof TYPES, one: string, group: string, left: RegExp, sort: string, first: RegExp][] = [
  ['items', 'items', 'Helmet', /^260 of 1,960 items$/, 'Armor', /Helmet|Head|Hood|Mask|Crown|Hat/],
  ['spells', 'spells', 'Blood', /^61 of 847 spells$/, 'Most used', /Blood/],
  ['passives', 'passives', 'Mining', /^4 of 677 passives$/, 'Name', /./],
  ['skills', 'skills', 'Kensei', /^\d+ of 334 skills$/, 'Name', /./],
  ['gems', 'gems', 'Heavy weapon', /^\d+ of 73 gems$/, 'Most used', /./],
  ['affixes', 'affixes', 'Firearm', /^16 of 100 affixes$/, 'Name', /./],
  ['enchantments', 'enchants', 'Minecraft', /^41 of 224 enchants$/, 'Name', /Aqua affinity/],
  ['materials', 'materials', 'Wood', /^12 of 330 materials$/, 'Flexibility', /./],
  ['multipliers', 'rules', 'Weapon mastery', /^23 of 91 rules$/, 'Name', /./],
  ['beams', 'beams', 'Fire', /^1 of 12 beams$/, 'Name', /Greater Fire Beam/],
];
for (const [type, many, group, left, sort, first] of CASES) test(`${type}: lists, filters, searches and sorts, also without a build`, async ({page}) => {
  await page.goto(`/database/${type}`);
  const [name, n] = TYPES[type];
  await expect(page.getByRole('heading', {level: 1})).toHaveText(name);
  await expect(count(page)).toHaveText(`${n} of ${n} ${many}`);
  await expect(main(page).getByRole('group', {name: 'List'}).getByRole('button', {pressed: true})).toHaveText(`${name} ${n}`);
  await main(page).getByRole('combobox').first().selectOption(group);
  await expect(count(page)).toHaveText(left);
  await main(page).getByRole('combobox', {name: 'Sort by'}).selectOption({label: sort});
  await expect(cards(page).first()).toContainText(first);
  await expect(cards(page).first()).toHaveAttribute('aria-pressed', 'true');
  // Both are read again until they agree, because the new order may not be drawn yet.
  await expect(async () => expect(await details(page).getByRole('heading', {level: 2}).textContent()).toBe(await cards(page).first().locator('b').first().textContent())).toPass({timeout: 10_000});
  await page.reload();
  await expect(count(page), 'the address holds the filters').toHaveText(left);
  await search(page).fill('zzzz');
  await expect(main(page)).toContainText('Nothing fits that.');
  await main(page).getByRole('button', {name: 'Clear the filters'}).click();
  await expect(count(page)).toHaveText(`${n} of ${n} ${many}`);
  await expect(search(page)).toHaveValue('');
});

test('with an open build every item says what it changes, and names the build', async ({page}) => {
  await withBuild(page, 'items');
  await expect(main(page)).toContainText('DPS changes are for Execution chain.');
  await expect(cards(page)).toHaveCount(14);
  const gains = await cards(page).evaluateAll(all => all.map(b => Number(b.textContent!.match(/\+([\d,]+) DPS$/)?.[1]!.replace(',', ''))));
  expect(gains).toEqual([...gains].sort((a, b) => b - a));
  expect(gains[0]).toBeGreaterThan(500);
  await expect(details(page)).toContainText(/\+[\d,]+ DPS on Execution chain/);
  await main(page).getByRole('button', {name: 'Show 24 more'}).click();
  await expect(cards(page)).toHaveCount(38);
  await main(page).getByRole('radio', {name: 'Table'}).click();
  await expect(main(page).getByRole('columnheader')).toHaveText(['Name', 'Kind', 'Damage', 'Speed', 'Builds', 'DPS']);
  expect(query(page)).toMatchObject({view: 'table'});
});
test('without an open build the DPS column is gone, and so is the sorting by it', async ({page}) => {
  await page.goto('/database/spells?view=table');
  await expect(main(page).getByRole('columnheader')).toHaveText(['Name', 'School', 'Cooldown', 'Mana', 'Builds']);
  await expect(main(page).getByRole('combobox', {name: 'Sort by'}).getByRole('option')).toHaveText(['Name', 'Most used']);
  await expect(main(page)).toContainText('Open a build to see what each one adds to it.');
  await expect(main(page)).not.toContainText('DPS');
});
test('kinds that do not go into a build by themselves have no DPS', async ({page}) => {
  await withBuild(page, 'materials?view=table');
  await expect(main(page).getByRole('columnheader')).toHaveText(['Name', 'Kind', 'Hardness', 'Density', 'Flexibility', 'Builds']);
  await expect(details(page).getByRole('button', {name: 'Add to build'})).toHaveCount(0);
});

test('the details show the numbers, the text and the ready builds that use it', async ({page}) => {
  await page.goto('/database/spells?q=blood%20slash');
  await cards(page).filter({hasText: 'Iron'}).first().click();
  await expect(details(page)).toContainText(/Cooldown\s*10s/);
  await expect(details(page)).toContainText('Slash forward to send out a concentrated blade of blood');
  await expect(details(page).getByRole('heading', {level: 3, name: /^Used in \d+ ready builds$/})).toBeVisible();
  await details(page).getByRole('link', {name: /Execution chain\s*764/}).click();
  await expect(page).toHaveURL('/builds/execution-chain');
  await page.goBack();
  await expect(details(page).getByRole('heading', {level: 2})).toHaveText('Blood Slash');
});
test('an address from the search opens the entry', async ({page}) => {
  await page.goto('/database/skills?item=bloodripper%7CReap');
  await expect(details(page).getByRole('heading', {level: 2})).toHaveText('Reap');
  await expect(details(page).getByRole('link', {name: 'On the page of Bloodripper'})).toHaveAttribute('href', '/classes/bloodripper?skill=Reap');
  await page.goto('/database/items?item=nothing');
  await expect(details(page).getByRole('heading', {level: 2}), 'the first one instead').not.toBeEmpty();
  await page.goto('/database/potions');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Page not found');
});

test('three entries can be compared, and a fourth is refused', async ({page}) => {
  await withBuild(page, 'spells');
  const press = (name: string) => details(page).getByRole('button', {name}).click();
  await press('Compare');
  await expect(compare(page)).toContainText('Pick another to compare with it.');
  for (const n of [1, 2]) { await cards(page).nth(n).click(); await press('Compare'); }
  await expect(compare(page).getByRole('button', {name: /^Remove /})).toHaveCount(3);
  await expect(compare(page)).toContainText(/DPS change\s*\+93\s*Cooldown\s*180s\s*Mana at max level\s*\d+/);
  await cards(page).nth(3).click();
  await expect(details(page).getByRole('button', {name: 'Compare is full'})).toBeDisabled();
  await page.reload();
  await expect(compare(page).getByRole('button', {name: /^Remove /}), 'the address holds them').toHaveCount(3);
  await cards(page).nth(0).click();
  await press('Remove from compare');
  await expect(compare(page).getByRole('button', {name: /^Remove /})).toHaveCount(2);
  await compare(page).getByRole('button', {name: /^Remove /}).first().click();
  await compare(page).getByRole('button', {name: /^Remove /}).first().click();
  await expect(compare(page)).toHaveCount(0);
});

// What to add, the step it opens, and how that step shows it.
const ADDS: [path: string, to: RegExp, shows: string | RegExp][] = [
  ['items?q=enigma', /\/build\/gear\?slot=weapon$/, 'Enigma'],
  ['spells?q=solar%20chorus', /\/build\/spells$/, 'Solar Chorus'],
  ['passives?q=vampiric%20oath', /\/build\/passives$/, 'Vampiric Oath'],
  ['beams?q=fire', /\/build\/spells$/, 'Greater Fire Beam'],
];
for (const [path, to, shows] of ADDS) test(`"Add to build" from ${path} opens the step with it on trial`, async ({page}) => {
  await withBuild(page, path);
  await expect(details(page).getByRole('heading', {level: 2})).toHaveText(shows);
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(page).toHaveURL(to);
  await expect(main(page)).toContainText(shows);
  const undo = main(page).getByRole('button', {name: /^Undo/}).first();
  await expect(undo).toBeVisible();
  await expect(dps(page).first()).not.toHaveText('764');
  await undo.click();
  await expect(dps(page).first()).toHaveText('764');
});
test('"Add to build" for a skill opens it in the step, also with a new class', async ({page}) => {
  await withBuild(page, 'skills?item=kensei%7CBoa');
  await expect(details(page)).toContainText('Your build does not have Kensei. This adds the class too. It needs Viper first.');
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(page).toHaveURL('/build/skills');
  await expect(main(page).getByRole('radio', {name: /^Kensei/})).toBeChecked();
  await expect(main(page).getByRole('heading', {name: 'Boa', exact: true})).toBeVisible();
  await expect(main(page).getByRole('button', {name: 'Boa rank 5', exact: true})).toHaveAttribute('aria-pressed', 'true');
});
test('what is on trial counts as part of the build, and stays when the next one is added', async ({page}) => {
  await withBuild(page, 'passives?q=vampiric%20oath');
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(page).toHaveURL('/build/passives');
  await page.getByRole('link', {name: 'Database'}).first().click();
  await main(page).getByRole('link', {name: /Passives/}).click();
  await search(page).fill('vampiric oath');
  await expect(details(page)).toContainText('Already in Execution chain');
  await expect(details(page).getByRole('link', {name: 'See it in the Builder'})).toHaveAttribute('href', '/build/passives');
  await page.goto('/database/spells?q=solar%20chorus');
  await details(page).getByRole('button', {name: 'Add to build'}).click();
  await expect(page).toHaveURL('/build/spells');
  await page.getByRole('link', {name: /Passives/}).first().click();
  await expect(main(page).getByRole('list', {name: 'Your passives'})).toContainText('Vampiric Oath');
});
test('without a build it starts a new one', async ({page}) => {
  await page.goto('/database/items?q=enigma');
  await details(page).getByRole('button', {name: 'Add to a new build'}).click();
  await expect(page).toHaveURL('/build/gear?slot=weapon');
  await expect(main(page)).toContainText('Enigma');
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
  test('the details open as a sheet', async ({page}) => {
    await withBuild(page, 'passives');
    await expect(count(page)).toHaveText('677 of 677 passives. DPS is for Execution chain.');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(main(page).getByRole('radio', {name: 'Table'})).toHaveCount(0);
    await cards(page).first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toContainText(/DPS on Execution chain/);
    await expect(sheet.getByRole('button', {name: 'Add to build'})).toBeVisible();
    await sheet.getByRole('button', {name: 'Close'}).click();
    await expect(sheet).toHaveCount(0);
    await expect(cards(page).first()).toBeFocused();
    await page.goto('/database/skills?item=bloodripper%7CReap');
    await expect(sheet.getByRole('heading', {name: 'Reap'})).toBeVisible();
  });
  test('the kind that is open is in view among the others', async ({page}) => {
    for (const type of ['affixes', 'multipliers', 'beams'] as const) {
      await page.goto(`/database/${type}`);
      const [name, n] = TYPES[type], chip = main(page).getByRole('button', {name: `${name} ${n}`});
      await expect(chip).toHaveAttribute('aria-pressed', 'true');
      await expect(chip).toBeInViewport({ratio: 1});
    }
  });
  for (const width of [390, 320]) test(`nothing is wider than ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height: 700});
    for (const path of ['', '/items', '/multipliers', '/beams', '/spells?compare=irons_spellbooks%3Ablood_slash~irons_spellbooks%3Ablood_needles~irons_spellbooks%3Aacupuncture']) {
      await page.goto(`/database${path}`);
      await expect(page.getByRole('heading', {level: 1})).toBeVisible();
      if (path) await expect(count(page)).toContainText(' of ');
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(width);
    }
  });
});

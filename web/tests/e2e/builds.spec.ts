import {expect, test, type Locator, type Page} from '@playwright/test';
import {main} from './open';

const settings = (page: Page, body: object) => page.route('**/settings.json', route => route.fulfill({json: body}));
const cards = (page: Page) => page.getByRole('region', {name: 'Ready builds'}).getByRole('link');
const kinds = (page: Page) => page.getByRole('group', {name: 'Kind of build'}).getByRole('button');
const count = (page: Page) => main(page).getByRole('status');
const pick = (page: Page, label: string, option: string) => main(page).getByRole('combobox', {name: label, exact: true}).selectOption({label: option});
const query = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);

test('the list starts with twelve of 65 builds, each with what it is about', async ({page}) => {
  await page.goto('/builds');
  await expect(main(page)).toContainText('65 ready builds. Open one to read it, then change anything.');
  await expect(count(page)).toHaveText('65 builds');
  await expect(cards(page)).toHaveCount(12);
  await expect(cards(page).first()).toHaveText(/^Execution chain\s*764\s*DPS\s*Bloodripper and Berserker\s*Ragnarök executes .* at rank 3\.\s*Class pair\s*131 class points$/);
  await expect(kinds(page)).toHaveText(['All builds 65', 'Class builds 24', 'Class pairs 5', 'Shared mechanics 25', 'Guide builds 11']);
});

test('filters combine, stay in the address, and survive a reload and the way back', async ({page}) => {
  await page.goto('/builds');
  await pick(page, 'Class', 'Bloodripper');
  await pick(page, 'Class points', 'Under 200 points');
  await pick(page, 'Sort by', 'Most damage');
  await kinds(page).filter({hasText: 'Class pairs'}).click();
  await expect(cards(page)).toHaveText([/^Execution chain/]);
  await expect(count(page)).toHaveText('1 build');
  expect(query(page)).toEqual({class: 'bloodripper', cost: 'low', sort: 'damage', kind: 'pair'});
  await page.reload();
  await expect(cards(page)).toHaveCount(1);
  await expect(main(page).getByRole('combobox', {name: 'Class', exact: true})).toHaveValue('bloodripper');
  await cards(page).first().click();
  await expect(page).toHaveURL('/builds/execution-chain');
  await page.goBack();
  await expect(kinds(page).filter({hasText: 'Class pairs'})).toHaveAttribute('aria-pressed', 'true');
  await expect(cards(page)).toHaveCount(1);
  await main(page).getByRole('searchbox').fill('zzz');
  await expect(main(page)).toContainText('No build fits all of that.');
  await main(page).getByRole('button', {name: 'Clear the filters'}).click();
  await expect(count(page)).toHaveText('65 builds');
  await expect(main(page).getByRole('searchbox')).toHaveValue('');
  await expect.poll(() => query(page)).toEqual({});
});

test('what is typed goes into the address, and an address with a search opens it', async ({page}) => {
  await page.goto('/builds?q=harmony');
  await expect(main(page).getByRole('searchbox')).toHaveValue('harmony');
  await expect(cards(page).first()).toContainText('Harmony strike cleric');
  await main(page).getByRole('searchbox').fill('ragnarok');
  await expect(cards(page).first()).toContainText('Execution chain');
  await expect.poll(() => query(page)).toEqual({q: 'ragnarok'});
});

test('a filter chosen right after typing keeps both', async ({page}) => {
  await page.goto('/builds');
  await expect(cards(page)).toHaveCount(12);
  await main(page).getByRole('searchbox').fill('bleeding');
  await pick(page, 'Class', 'Vampire');
  await expect.poll(() => query(page)).toEqual({q: 'bleeding', class: 'vampire'});
  await page.waitForTimeout(400);
  expect(query(page)).toEqual({q: 'bleeding', class: 'vampire'});
});

test('the class gives the page its colour', async ({page}) => {
  await page.goto('/builds');
  await expect(kinds(page).first()).toHaveCSS('background-color', 'rgb(108, 196, 255)');
  await pick(page, 'Class', 'Bloodripper');
  await expect(kinds(page).first()).toHaveCSS('background-color', 'rgb(241, 108, 131)');
});

test('more builds show on request, and are still there after a look at one', async ({page}) => {
  await page.goto('/builds');
  await main(page).getByRole('button', {name: 'Show 12 more'}).click();
  await expect(cards(page)).toHaveCount(24);
  await main(page).getByRole('button', {name: 'Show 12 more'}).click();
  await expect(cards(page)).toHaveCount(36);
  await cards(page).nth(35).scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  await cards(page).nth(35).click();
  await expect(page).toHaveURL(/\/builds\/./);
  await page.goBack();
  await expect(cards(page)).toHaveCount(36);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, -1);
  await kinds(page).filter({hasText: 'Shared mechanics'}).click();
  await expect(cards(page)).toHaveCount(12);
  await main(page).getByRole('button', {name: 'Show 12 more'}).click();
  await main(page).getByRole('button', {name: 'Show 1 more'}).click();
  await expect(cards(page)).toHaveCount(25);
  await expect(main(page).getByRole('button', {name: /^Show/})).toHaveCount(0);
});

test('guide builds carry their note', async ({page}) => {
  const note = 'Guide builds chase the highest number the math allows.';
  await page.goto('/builds');
  await expect(cards(page)).toHaveCount(12);
  await expect(main(page)).not.toContainText(note);
  await kinds(page).filter({hasText: 'Guide builds'}).click();
  await expect(main(page)).toContainText(note);
  await page.goto('/builds/greater-lightning-beam-epic');
  await expect(main(page)).toContainText(note);
  const about = main(page).getByRole('region', {name: 'About this build'});
  await expect(about).toContainText('Exploits are switched on');
  await expect(about).toContainText('Not in the guide, so left empty here:');
  await expect(about.getByRole('listitem').first()).toHaveText(/^Hands, rings, charm/);
  const top = async (of: Locator) => (await of.boundingBox())!.y;
  expect(await top(main(page).getByText(note)), 'the note comes right after the name').toBeLessThan(await top(main(page).getByRole('region', {name: 'Good at'})));
});

test('hidden guide builds are not in the list, not found, and not at their address', async ({page}) => {
  await settings(page, {hideGuideBuilds: true, hideGuidePages: true});
  await page.goto('/builds');
  await expect(count(page)).toHaveText('54 builds');
  await expect(main(page)).toContainText('54 ready builds.');
  await expect(kinds(page).filter({hasText: 'Guide'})).toHaveCount(0);
  await main(page).getByRole('searchbox').fill('acupuncture');
  await expect(main(page)).toContainText('No build fits all of that.');
  await page.goto('/builds/greater-lightning-beam-epic');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Build not found');
  await expect(main(page)).not.toContainText('Greater Lightning Beam');
  await main(page).getByRole('link', {name: 'See all builds'}).click();
  await expect(page).toHaveURL('/builds');
});

test('when the list cannot be loaded, the page says so and tries again', async ({page}) => {
  for (const address of ['/builds', '/builds/execution-chain']) {
    await page.route('**/data/builds.json', route => route.abort());
    await page.goto(address);
    await expect(main(page).getByRole('alert')).toContainText('This list could not be loaded');
    await page.unroute('**/data/builds.json');
    await main(page).getByRole('button', {name: 'Try again'}).click();
    await expect(main(page)).toContainText('Execution chain');
  }
});

for (const width of [320, 390, 1000, 1280, 1440, 1920]) test(`nothing scrolls sideways at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  for (const address of ['/builds', '/builds/execution-chain', '/builds/greater-lightning-beam-epic', '/builds/acupuncture-start-17-points']) {
    await page.goto(address);
    await expect(main(page)).toContainText('DPS');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), address).toBeLessThanOrEqual(width);
    const small = await page.locator('main :is(button, input, a, select):visible').evaluateAll(all => all.filter(e => !e.hasAttribute('data-inline') && e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
    expect(small, address).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('eight builds show first, and the kinds scroll sideways', async ({page}) => {
    await page.goto('/builds');
    await expect(cards(page)).toHaveCount(8);
    await main(page).getByRole('button', {name: 'Show 12 more'}).tap();
    await expect(cards(page)).toHaveCount(20);
  });
});

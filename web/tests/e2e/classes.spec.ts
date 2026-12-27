import {expect, test, type Page} from '@playwright/test';
import {main} from './open';

const cards = (page: Page) => page.getByRole('region', {name: 'All classes'}).getByRole('link');
const styles = (page: Page) => page.getByRole('group', {name: 'Playstyle'}).getByRole('button');
const count = (page: Page) => main(page).getByRole('status');
const rows = (page: Page) => main(page).getByRole('table').getByRole('row').filter({has: page.getByRole('link')});
const first = (page: Page, n: number) => rows(page).getByRole('link').evaluateAll((links, n) => links.slice(0, n).map(a => a.querySelector('b')!.textContent), n);
const query = (page: Page) => Object.fromEntries(new URL(page.url()).searchParams);
const FOOT = 'Each class is rated on its own skills, in its ready build’s gear. The numbers come from the pack’s files, not from testing in game. DPS leaves out summons, healing and many other effects.';

test('every class has a card with how it plays, its DPS and what it is best at', async ({page}) => {
  await page.goto('/classes');
  await expect(main(page)).toContainText('How each one plays, how strong it is, and what every skill does.');
  await expect(count(page)).toHaveText('24 classes');
  await expect(cards(page)).toHaveCount(24);
  await expect(cards(page).first()).toHaveText(/^Kensei\s*Duelist, Katana\s*A timing-based katana duelist .* Spirit Samurai\.\s*224 DPS on its own\s*Best at damage\s*Little or no healing, mobility and control$/);
  await expect(cards(page).filter({hasText: 'Soulbinder'})).toContainText('Supporters only');
  await expect(cards(page).filter({hasText: 'Pirate'}), 'nothing stands out').not.toContainText('Best at');
  await expect(cards(page).filter({hasText: 'Berserker'}), 'it has some of everything').not.toContainText('Little or no');
  await expect(main(page)).toContainText(FOOT);
  await cards(page).filter({hasText: 'War Sickle'}).click();
  await expect(page).toHaveURL('/classes/bloodripper');
});

test('search and playstyle combine, stay in the address, and survive a reload and the way back', async ({page}) => {
  await page.goto('/classes');
  await expect(styles(page)).toHaveText(['Any playstyle 24', 'Melee 16', 'Ranged 11', 'Magic 15', 'Mobile 12', 'Companion 9', 'Support 5', 'Stealth 5', 'Control 5', 'Affliction 5', 'Summoner 3', 'Tank 2', 'Utility 2']);
  await styles(page).filter({hasText: 'Tank'}).click();
  await expect(count(page)).toHaveText('2 classes');
  await main(page).getByRole('searchbox').fill('holy');
  await expect(count(page)).toHaveText('1 class');
  await expect(page).toHaveURL(/q=holy/);
  expect(query(page)).toEqual({style: 'Tank', q: 'holy'});
  await page.reload();
  await expect(cards(page)).toHaveText([/^Guardian/]);
  await cards(page).click();
  await expect(page).toHaveURL('/classes/guardian');
  await page.goBack();
  await expect(cards(page)).toHaveText([/^Guardian/]);
  await expect(main(page).getByRole('searchbox')).toHaveValue('holy');
});

test('nothing that fits: it says so, and one press shows all again', async ({page}) => {
  await page.goto('/classes?view=compare&style=Tank&q=zzz');
  await expect(main(page)).toContainText('No class fits that.');
  await main(page).getByRole('button', {name: 'Clear the filters'}).click();
  await expect(rows(page), 'still comparing').toHaveCount(24);
  expect(query(page)).toEqual({view: 'compare'});
});

test('the cards can be sorted', async ({page}) => {
  await page.goto('/classes');
  const sort = main(page).getByRole('combobox', {name: 'Sort by'});
  await expect(sort).toHaveValue('pack');
  await sort.selectOption({label: 'Healing'});
  await expect(cards(page).first()).toHaveText(/^Vampire/);
  expect(query(page)).toEqual({sort: 'healing'});
});

test('Compare is a table that starts with the most damage and sorts by every rating', async ({page}) => {
  await page.goto('/classes?sort=healing');
  await main(page).getByRole('radio', {name: 'Compare'}).click();
  await expect.poll(() => first(page, 3)).toEqual(['Berserker', 'Bloodripper', 'Battlemage']);
  expect(query(page), 'another view starts with its own order').toEqual({view: 'compare'});
  await expect(rows(page).first()).toHaveText(/^Berserker\s*Bloodlust brawler\s*849\s*5\s*1\.5\s*1\.5\s*2\.5\s*3\s*Both$/);
  await expect(main(page).getByRole('columnheader', {name: 'Damage'})).toHaveAttribute('aria-sort', 'descending');
  await main(page).getByRole('button', {name: 'Control', exact: true}).click();
  await expect.poll(() => first(page, 2)).toEqual(['Stormborn', 'Conjurer']);
  await expect(main(page).getByRole('columnheader', {name: 'Control'})).toHaveAttribute('aria-sort', 'descending');
  await expect(main(page).getByRole('columnheader', {name: 'Damage'})).not.toHaveAttribute('aria-sort');
  await main(page).getByRole('button', {name: 'DPS', exact: true}).click();
  await expect.poll(() => first(page, 1)).toEqual(['Berserker']);
  await expect(main(page)).toContainText(FOOT);
  // The link of the row lies over its cells.
  const cell = (await rows(page).nth(1).getByText('779').boundingBox())!;
  await page.mouse.click(cell.x + 4, cell.y + 4);
  await expect(page, 'the whole row leads to the class').toHaveURL('/classes/bloodripper');
});

test('the lists could not be loaded: it says so and tries again', async ({page}) => {
  let broken = true;
  await page.route('**/data/class-numbers.json', route => broken ? route.fulfill({status: 503}) : route.continue());
  await page.goto('/classes');
  await expect(main(page).getByRole('alert')).toContainText('This list could not be loaded (503).');
  broken = false;
  await main(page).getByRole('button', {name: 'Try again'}).click();
  await expect(cards(page)).toHaveCount(24);
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});

  test('Compare shows one rating at a time as bars', async ({page}) => {
    await page.goto('/classes?view=compare');
    const list = page.getByRole('region', {name: 'All classes'}).getByRole('link'), by = page.getByRole('group', {name: 'Compare by'}).getByRole('button');
    await expect(main(page).getByRole('table')).toHaveCount(0);
    await expect(by).toHaveText(['Damage', 'Toughness', 'Healing', 'Mobility', 'Control']);
    await expect(by.first()).toHaveAttribute('aria-pressed', 'true');
    await expect(list.first()).toHaveText(/^Berserker\s*849 DPS$/);
    await by.filter({hasText: 'Healing'}).click();
    await expect(list.first()).toHaveText(/^Vampire\s*Excellent, 5 of 5$/);
    await list.first().click();
    await expect(page).toHaveURL('/classes/vampire');
  });
});

for (const width of [320, 390, 1000, 1280]) test(`nothing scrolls sideways at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 800});
  for (const address of ['/classes', '/classes?view=compare', '/classes/gunslinger', '/classes/plague_doctor?skill=Pestilence', '/classes/soulbinder']) {
    await page.goto(address);
    await expect(main(page)).toContainText('DPS');
    expect([address, await page.evaluate(() => document.documentElement.scrollWidth)]).toEqual([address, width]);
  }
});

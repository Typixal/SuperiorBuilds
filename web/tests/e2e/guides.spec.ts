import {expect, test, type Page} from '@playwright/test';
import {main} from './open';

const settings = (page: Page, body: object) => page.route('**/settings.json', route => route.fulfill({json: body}));
const all = {hideGuideBuilds: false, hideGuidePages: false}, hidden = {hideGuideBuilds: false, hideGuidePages: true};
const title = (page: Page) => page.getByRole('heading', {level: 1});
const list = (page: Page) => main(page).getByRole('navigation', {name: 'Guides'});
const part = (page: Page, name: string) => main(page).getByRole('region', {name, exact: true});

test('/guides leads to the first guide, and the list to the others', async ({page}) => {
  await page.goto('/guides');
  await expect(page).toHaveURL('/guides/how-builds-work');
  await expect(title(page)).toHaveText('How builds work in this pack');
  await list(page).getByRole('link', {name: 'Seven Curses'}).click();
  await expect(title(page)).toHaveText('Ring of the Seven Curses');
  await expect(list(page).locator('[aria-current=page]')).toHaveText('Seven Curses');
});

test('a guide has its sections at the left, and an address for each', async ({page}) => {
  await page.goto('/guides/seven-curses');
  await list(page).getByRole('link', {name: 'Suggested setup'}).click();
  await expect(page).toHaveURL('/guides/seven-curses#suggested-setup');
  await expect(part(page, 'Suggested setup')).toBeInViewport();
  await page.goto('/guides/seven-curses#cursed-materials');
  await expect(part(page, 'Cursed materials').getByRole('heading').first(), 'also when it is opened there').toBeInViewport();
});

test('cursed gear has its text and source, and leads to the database', async ({page}) => {
  await page.goto('/guides/seven-curses');
  const pearl = part(page, 'Gear that needs the ring').getByRole('listitem').filter({hasText: 'Enchanter\'s Pearl'}).first();
  await expect(pearl).toContainText('Adds one charm slot');
  await expect(pearl).toContainText('How to get it');
  await expect(pearl.getByRole('link')).toHaveAttribute('href', '/database/items?item=enigmaticlegacy%3Aenchanter_pearl');
  await expect(part(page, 'Extra drops while you wear it').getByRole('row')).toHaveCount(25);
});

test('the passive tree lists what conflicts', async ({page}) => {
  await page.goto('/guides/passive-tree');
  const beast = part(page, 'Beastmaster').getByRole('listitem').filter({hasText: 'One True Beast'}).first();
  await expect(beast).toContainText('Keystone, 10 points');
  await expect(beast).toContainText('Only 1 Totem Pet can be active.', {useInnerText: true});
  await expect(beast).toContainText(/Conflicts with .*Grand Menagerie|Conflicts with \w+/);
});

test('the five builds of the codex lead to their ready builds', async ({page}) => {
  await page.goto('/guides/codex-builds');
  const chain = part(page, 'Execution chain');
  await expect(chain).toContainText('Highest ceiling, best for packs');
  await expect(chain).toContainText('At 10 stacks that is 40%.');
  await expect(chain).toContainText('86 points');
  await expect(chain.getByRole('link', {name: 'See the build'})).toHaveAttribute('href', '/builds/execution-chain');
  await expect(chain.getByRole('link', {name: 'See every link between them'})).toHaveAttribute('href', '/guides/combos?a=bloodripper&b=berserker');
});

test('combos show what two classes do for each other', async ({page}) => {
  await page.goto('/guides/combos');
  await expect(title(page)).toHaveText('Class combos');
  await main(page).getByRole('combobox', {name: 'First class'}).selectOption({label: 'Bloodripper'});
  await main(page).getByRole('combobox', {name: 'Second class'}).selectOption({label: 'Vampire'});
  await expect(page).toHaveURL('/guides/combos?a=bloodripper&b=vampire');
  await expect(part(page, 'Why it works')).toContainText("Vampire's claws and burst need Bleeding");
  await expect(part(page, 'How they link')).toContainText(/Bleeding\s*Bloodripper creates it with Ripping Flesh/);
  await expect(part(page, 'What to expect')).toContainText('You swing one at a time, so choose a main.');
  await part(page, 'Partners for Bloodripper').getByRole('button', {name: /^Berserker/}).click();
  await expect(page).toHaveURL('/guides/combos?a=bloodripper&b=berserker');
  await main(page).getByRole('button', {name: 'Swap the classes'}).click();
  await expect(page).toHaveURL('/guides/combos?a=berserker&b=bloodripper');
  await main(page).getByRole('combobox', {name: 'Second class'}).selectOption({label: 'Berserker'});
  await expect(main(page)).toContainText('Pick two different classes.');
  await expect(main(page).getByRole('option', {name: 'Paladin'})).toHaveCount(0);
});

for (const [name, heading] of [['max-damage', 'Max damage from any source'], ['max-spell', 'Max spell damage: Blood school, Acupuncture']] as const) {
  test(`${name} shows only if the settings allow it`, async ({page}) => {
    await settings(page, all);
    await page.goto(`/guides/${name}`);
    await expect(title(page)).toHaveText(heading);
    await expect(list(page).getByRole('link', {name: 'Max damage'})).toHaveCount(1);
    await expect(main(page).getByRole('link', {name: 'Open its build'}).first()).toHaveAttribute('href', /^\/builds\//);
    await page.unroute('**/settings.json');
    await settings(page, hidden);
    await page.reload();
    await expect(title(page)).toHaveText('Guide not found');
    await page.goto('/guides/gear');
    await expect(list(page).getByRole('link', {name: 'Gear', exact: true})).toHaveCount(1);
    await expect(list(page).getByRole('link', {name: /^Max/})).toHaveCount(0);
    await page.goto('/search?q=max+damage');
    await expect(main(page).getByRole('region', {name: 'Guides'})).toHaveCount(0);
  });
}
test('with guide builds hidden, a guide has no links to them and no empty column', async ({page}) => {
  await settings(page, {hideGuideBuilds: true, hideGuidePages: false});
  await page.goto('/guides/max-spell');
  await expect(part(page, 'Progression').getByRole('columnheader')).toHaveText(['Stage', 'Setup', 'Estimated damage per cast']);
  await expect(main(page).getByRole('link', {name: 'Open its build'})).toHaveCount(0);
});
test('an unknown guide says so', async ({page}) => {
  await page.goto('/guides/nothing');
  await expect(title(page)).toHaveText('Guide not found');
  await main(page).getByRole('link', {name: 'See the guides'}).click();
  await expect(page).toHaveURL('/guides/how-builds-work');
});

test('a term is marked once in each panel, and explains itself on hover and focus', async ({page}) => {
  await page.goto('/guides/codex-builds');
  const chain = part(page, 'Execution chain'), term = chain.getByRole('button', {name: 'Laceration', exact: true}), meaning = page.getByRole('tooltip').filter({visible: true});
  await expect(term).toHaveCount(1);
  await term.hover();
  await expect(meaning).toHaveCount(1);
  await page.mouse.move(5, 5);
  await expect(meaning).toHaveCount(0);
  await term.focus();
  await expect(meaning).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(meaning).toHaveCount(0);
});

test('the glossary has all terms, a search and the three types', async ({page}) => {
  await page.goto('/glossary');
  const rows = main(page).getByRole('listitem'), types = main(page).getByRole('group', {name: 'Type'});
  await expect(rows).toHaveCount(228);
  await expect(types.getByRole('button')).toHaveText([/^All\s*228$/, /^Effects\s*\d+$/, /^Spells\s*\d+$/, /^Terms\s*\d+$/]);
  await main(page).getByRole('searchbox', {name: 'Search terms'}).fill('absorption hearts');
  await expect(page).toHaveURL('/glossary?q=absorption+hearts');
  await expect(rows.first()).toContainText('Unused absorption hearts expire when the effect ends.');
  await main(page).getByRole('searchbox').fill('');
  await types.getByRole('button', {name: /^Spells/}).click();
  await expect(page).toHaveURL('/glossary?type=spell');
  await main(page).getByRole('searchbox').fill('zzzz');
  await main(page).getByRole('button', {name: 'Clear the search'}).click();
  await expect(rows).toHaveCount(228);
});
test('a term from the search stands first in the glossary', async ({page}) => {
  await page.goto('/search?q=laceration');
  await main(page).getByRole('region', {name: 'Terms'}).getByRole('link').first().click();
  await expect(page).toHaveURL('/glossary?q=Laceration');
  await expect(main(page).getByRole('listitem').first()).toContainText(/^Laceration/);
});

for (const width of [320, 390, 1000, 1280, 1920]) test(`nothing scrolls sideways at ${width}, and controls are big enough`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  await settings(page, all);
  for (const address of ['/commands', '/commands?build=execution-chain', '/guides/how-builds-work', '/guides/combos', '/guides/codex-builds', '/guides/max-spell', '/glossary', '/classes/bloodripper']) {
    await page.goto(address);
    await expect(main(page).getByRole('listitem').or(main(page).getByRole('button')).first()).toBeVisible();
    await expect(main(page)).not.toContainText('Loading');
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), address).toBeLessThanOrEqual(width);
    // Links inside a text may be as high as its line.
    const small = await page.locator('main :is(button, input, select, nav a):visible').evaluateAll((all, least) => all.filter(e => !e.hasAttribute('data-inline') && e.getBoundingClientRect().height < least).map(e => e.outerHTML.slice(0, 90)), width < 1000 ? 43.5 : 39.5);
    expect(small, address).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('a term explains itself on a tap, and tables scroll by themselves', async ({page}) => {
    await settings(page, all);
    await page.goto('/guides/codex-builds');
    await part(page, 'Execution chain').getByRole('button', {name: 'Laceration', exact: true}).tap();
    await expect(page.getByRole('tooltip').filter({visible: true})).toHaveCount(1);
    for (const address of ['/guides/max-damage', '/guides/gear', '/guides/how-builds-work', '/guides/combos', '/glossary']) {
      await page.goto(address);
      await expect(title(page)).not.toHaveText('Guide');
      expect(await page.evaluate(() => document.documentElement.scrollWidth), address).toBe(390);
    }
  });
});

for (const [name, id, title] of [['passive-tree', 'small-nodes-for-executions', 'Small nodes for Executions'], ['codex-builds', 'how-to-read-the-points', 'How to read the points']] as const)
  test(`a link to the last part of ${name} leads there, below all that is drawn from the data`, async ({page}) => {
    // The data comes after the text.
    await page.route('**/data/{guides,class-texts}.json', async route => { await new Promise(done => setTimeout(done, 400)); await route.continue(); });
    await page.goto(`/guides/${name}#${id}`);
    await page.waitForLoadState('networkidle');
    await expect(part(page, title).getByRole('heading').first()).toBeInViewport();
  });

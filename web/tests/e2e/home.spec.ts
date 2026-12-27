import {expect, test, type Page} from '@playwright/test';

/** Puts ready builds into the storage as if the player had saved them. The last one is the newest. */
async function save(page: Page, names: [n: number, name: string][]) {
  await page.goto('/no/such/page');
  await page.evaluate(async names => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    for (const [i, [n, name]] of names.entries()) {
      const id = `t${i}`;
      localStorage.setItem(`build:${id}`, JSON.stringify({at: 1000 + i, build: {...await engine.readyBuild(n), id, name}}));
    }
  }, names);
  await page.goto('/');
}
const section = (page: Page, name: string) => page.getByRole('region', {name});

test('without saved builds there is no place for them', async ({page}) => {
  await page.goto('/');
  await expect(section(page, 'Ready builds').getByRole('link', {name: /Invisible fire monk/})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Your builds'})).toHaveCount(0);
});

test('the two main ways on', async ({page}) => {
  await page.goto('/');
  await page.getByRole('link', {name: 'Import a build'}).click();
  await expect(page).toHaveURL('/build/start/import');
  await page.goBack();
  await page.getByRole('link', {name: 'Start a build'}).click();
  await expect(page).toHaveURL('/build/start');
});

test('the example build can be changed and opened, and gives the page its colour', async ({page}) => {
  await page.goto('/');
  const example = section(page, 'Example build'), title = example.getByRole('heading'), start = page.getByRole('link', {name: 'Start a build'});
  await expect(title).toHaveText('Execution chain');
  await expect(example).toContainText('Bloodripper and Berserker');
  await expect(example).toContainText('764');
  await expect(start).toHaveCSS('background-color', 'rgb(241, 108, 131)');
  await example.getByRole('button', {name: 'Show another'}).click();
  await expect(title).not.toHaveText('Execution chain');
  const name = await title.textContent();
  await example.getByRole('link', {name: 'See this build'}).click();
  await expect(page).toHaveURL(`/builds/${name!.toLowerCase().replaceAll(' ', '-')}`);
});

test('eight ready builds, best first, filtered by playstyle', async ({page}) => {
  await page.goto('/');
  const ready = section(page, 'Ready builds'), cards = ready.getByRole('link').filter({hasNotText: 'See all'});
  await expect(cards).toHaveCount(8);
  await expect(cards.first()).toContainText('Invisible fire monk1,330');
  await expect(cards.nth(1)).toContainText('Thrown hits give twice the Bloodlust of melee hits.');
  await expect(cards.nth(1)).not.toContainText('Sunbeam');
  await ready.getByRole('button', {name: 'Tank'}).click();
  await expect(cards).toHaveCount(2);
  await expect(cards).toContainText([/^War cry fortress|^Holy sanctuary/, /^War cry fortress|^Holy sanctuary/]);
});

test('the number of builds leaves out hidden ones', async ({page}) => {
  await page.goto('/');
  await expect(page.getByRole('link', {name: 'See all 65'})).toHaveAttribute('href', '/builds');
  await page.route('**/settings.json', route => route.fulfill({json: {hideGuideBuilds: true, hideGuidePages: true}}));
  await page.reload();
  await expect(page.getByRole('link', {name: 'See all 54'})).toBeVisible();
});

test('the database cards lead to their lists', async ({page}) => {
  await page.goto('/');
  const look = section(page, 'Look something up');
  await expect(look.getByRole('link', {name: /1,960\s*Items/})).toHaveAttribute('href', '/database/items');
  await expect(look.getByRole('link')).toHaveCount(5);
});

test('saved builds show with their damage, newest first, and open in the Builder', async ({page}) => {
  await save(page, [[0, 'My chain'], [19, 'My stalker']]);
  const mine = section(page, 'Your builds').getByRole('button');
  await expect(mine).toHaveText([/My stalker.*Vampire and 3 more.*601.*DPS/, /My chain.*Bloodripper and Berserker.*764.*DPS/]);
  await mine.last().click();
  await expect(page).toHaveURL('/build/gear');
  await page.goto('/build/start');
  await expect(page.getByRole('link', {name: /Carry on with\s*My chain/})).toContainText('764');
});

test('six saved builds show at first, the rest on request', async ({page}) => {
  await save(page, Array.from({length: 8}, (_, i) => [0, `Build ${i}`]));
  const mine = section(page, 'Your builds').getByRole('button');
  await expect(mine).toHaveCount(7);
  await section(page, 'Your builds').getByRole('button', {name: 'Show all 8'}).click();
  await expect(mine).toHaveCount(8);
  await expect(mine.last()).toContainText('Build 0');
});

test('a saved build that cannot be read is mentioned, the others show', async ({page}) => {
  await save(page, [[0, 'My chain']]);
  await page.evaluate(() => localStorage.setItem('build:cut', '{"at":2,"bui'));
  await page.reload();
  const mine = section(page, 'Your builds');
  await expect(mine.getByRole('button')).toHaveText([/My chain/]);
  await expect(mine).toContainText('A saved build could not be read. It was set aside');
});

test('when the engine cannot start, saved builds show without their damage', async ({page}) => {
  await save(page, [[0, 'My chain']]);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/engine.wasm', route => route.abort());
  await page.reload();
  await expect(section(page, 'Your builds').getByRole('button')).toHaveText(/My chain.*\?.*DPS/);
  expect(await page.evaluate(() => localStorage.getItem('build:t0')), 'it stays saved').not.toBeNull();
  expect(errors).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('saved builds come before the example, and four ready builds show', async ({page}) => {
    await save(page, [[0, 'My chain']]);
    const top = async (name: string) => (await section(page, name).boundingBox())!.y;
    await expect(section(page, 'Your builds')).toContainText('My chain');
    expect(await top('Your builds')).toBeLessThan(await top('Example build'));
    await expect(section(page, 'Ready builds').getByRole('link').filter({visible: true}).filter({hasNotText: 'See all'})).toHaveCount(4);
  });
});

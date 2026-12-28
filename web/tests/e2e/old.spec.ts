// What people bring along from the old site: links, saved builds and codes.
import {readFileSync} from 'node:fs';
import {expect, test} from '@playwright/test';
import {dps, main} from './open';

const title = (page: import('@playwright/test').Page) => page.getByRole('heading', {level: 1});
const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

for (const [old, now, name] of [
  ['/#/pages/all-builds.html#builds/kensei', '/classes/kensei', 'Kensei'],
  ['/pages/all-builds.html#gear', '/database/items', 'Items'],
  ['/#/codex/index.html#combos', '/guides/combos', 'Class combos'],
  ['/codex/index.html', '/classes', 'Classes'],
  ['/#/pages/commands.html#boss', '/commands?group=bosses-and-difficulty', 'Commands'],
  ['/#/api/builder/guide/beam-epic', '/builds/greater-lightning-beam-epic', 'Greater Lightning Beam (Epic)'],
  ['/#search:reap', '/search?q=reap', 'Search'],
  ['/#/builder', '/build/start', 'How do you want to start?'],
] as const) test(`${old} leads to ${now}`, async ({page}) => {
  await page.goto('/glossary');
  await page.goto(old);
  await expect(page).toHaveURL(now);
  await expect(title(page)).toHaveText(name);
  await page.goBack();
  await expect(page, 'the old address is not in the way back').toHaveURL('/glossary');
});

test('an old link also works from the home page', async ({page}) => {
  await page.goto('/');
  await expect(title(page)).toHaveText('Make your Superior RPG build');
  await page.evaluate(() => { location.hash = '/codex/index.html#monk'; });
  await expect(page).toHaveURL('/classes/monk');
});

test('an old link that no longer means anything shows the home page', async ({page}) => {
  await page.goto('/#/nothing/like/this');
  await expect(title(page)).toHaveText('Make your Superior RPG build');
});

test('a link to a guide build that is hidden leads to all builds', async ({page}) => {
  await page.route('**/settings.json', route => route.fulfill({json: {hideGuideBuilds: true, hideGuidePages: true}}));
  await page.goto('/#/api/builder/guide/beam-epic');
  await expect(page).toHaveURL('/builds');
});

test('a link to a guide that is hidden says so and leads on', async ({page}) => {
  await page.goto('/#/pages/max-damage.html#beam');
  await expect(title(page)).toHaveText('Guide not found');
  await main(page).getByRole('link', {name: 'See the guides'}).click();
  await expect(page).toHaveURL('/guides/how-builds-work');
});

test('a build that the old site saved is on the home page and opens as it was', async ({page}) => {
  const saves: Record<string, string> = read('../old-save.json'), [key] = Object.keys(saves);
  await page.addInitScript(all => { for (const [k, v] of Object.entries(all)) if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, saves);
  await page.goto('/');
  const card = main(page).getByRole('button', {name: /Saved on the old site/});
  await expect(card).toContainText('764');
  await card.click();
  await expect(page).toHaveURL('/build/gear');
  await expect(dps(page)).toHaveText(/764/);
  expect(await page.evaluate(k => JSON.parse(localStorage.getItem(k!)!).build, key), 'opening it changes nothing').toEqual(JSON.parse(saves[key!]!).build);
});

test('an old build code opens', async ({page}) => {
  const {code, name} = read('../../../tests/reference.json')[0];
  await page.goto('/build/start/import');
  await main(page).getByRole('textbox').fill(code);
  await expect(main(page)).toContainText(name);
  await main(page).getByRole('button', {name: /open/i}).click();
  await expect(dps(page)).toHaveText(/230/);
});

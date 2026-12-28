import {expect, test, type Page} from '@playwright/test';
import {dps, main, open, saved} from './open';

const part = (page: Page, name: string) => main(page).getByRole('region', {name, exact: true});
const mode = (page: Page, name: string) => main(page).getByRole('radio', {name}).click();
const results = (page: Page) => page.getByRole('region', {name: 'Results'});
const NONE = 'b.elixirs = []';
const long = {timeout: 30000};
test.use({viewport: {width: 1440, height: 1000}, permissions: ['clipboard-read', 'clipboard-write']});

test('elixirs go on and off, say what each adds, and undo brings one back', async ({page}) => {
  await open(page, 'review');
  await mode(page, 'Advanced');
  const edge = part(page, 'All elixirs').getByRole('button', {name: /^Duelist's Edge Elixir/});
  await expect(edge).toHaveAttribute('aria-pressed', 'true');
  await expect(edge).toContainText('+247', long);
  await edge.click();
  await expect(edge).toHaveAttribute('aria-pressed', 'false');
  await expect(dps(page)).toHaveText('518');
  await expect.poll(async () => (await saved(page))?.elixirs).toEqual(['blood_affinity_elixir']);
  await main(page).getByRole('button', {name: 'Undo', exact: true}).click();
  await expect(dps(page)).toHaveText('764');
});

test('all 38 elixirs are there on request, those in the build and the best first', async ({page}) => {
  await open(page, 'review', {change: "b.elixirs = ['silver_vein_elixir']"});
  await mode(page, 'Advanced');
  const all = part(page, 'All elixirs').getByRole('button', {name: /Elixir/});
  await expect(all.first()).toContainText('Silver Vein Elixir');
  await expect(all.nth(1)).toContainText("Duelist's Edge Elixir", long);
  await expect(all).toHaveCount(12);
  await part(page, 'All elixirs').getByRole('button', {name: 'Show all 38'}).click();
  await expect(all).toHaveCount(38);
  await expect(all.nth(12), 'the focus goes to the first new one').toBeFocused();
});

test('a pet attacks too', async ({page}) => {
  await open(page, 'review');
  await mode(page, 'Advanced');
  const pets = part(page, 'Pets');
  await pets.getByRole('button', {name: 'Show all 29'}).click();
  await expect(pets.getByRole('button', {name: /^Crow/})).toContainText(/1 damage, 20 Spirit\s*\+1/, long);
  await pets.getByRole('button', {name: /^Crow/}).click();
  await expect(dps(page)).toHaveText('765');
  await expect(results(page).getByRole('region', {name: 'Damage from'})).toContainText('Crow');
  await pets.getByRole('button', {name: /^Crow/}).click();
  await expect(dps(page)).toHaveText('764');
  await expect.poll(async () => (await saved(page))?.stacks).toEqual({});
});

test('the warning about too many pets leads to them, also from Simple', async ({page}) => {
  await open(page, 'review', {change: "for (const p of ['Tiger', 'Crocodile']) b.stacks['Pet: ' + p] = 1"});
  const fix = part(page, 'Fix these first');
  await expect(fix).toContainText('They take 130 Spirit, and you have 100.');
  await expect(part(page, 'Pets')).toHaveCount(0);
  await fix.getByRole('link', {name: 'Fix Pets'}).click();
  await expect(part(page, 'Pets')).toBeInViewport();
  await expect(main(page).getByRole('radio', {name: 'Advanced'})).toBeChecked();
  await part(page, 'Pets').getByRole('button', {name: /^Tiger/}).click();
  await expect(fix).not.toContainText('Spirit');
});

test('an extra stat counts, shows, and can be removed', async ({page}) => {
  await open(page, 'review');
  await mode(page, 'Advanced');
  const extra = part(page, 'Extra stats');
  await extra.getByRole('combobox', {name: 'Stat'}).fill('attack damage');
  await extra.getByRole('combobox', {name: 'How it counts'}).selectOption('Percent');
  await extra.getByRole('textbox', {name: 'Number'}).fill('20');
  await page.keyboard.press('Enter');
  await expect(extra.getByRole('listitem')).toHaveText([/\+20% Attack damage/]);
  await expect(dps(page)).toHaveText('853');
  await expect(extra.getByRole('combobox', {name: 'Stat'}), 'ready for the next one').toHaveValue('');
  await expect(extra.getByRole('combobox', {name: 'Stat'})).toBeFocused();
  await extra.getByRole('button', {name: 'Remove +20% Attack damage'}).click();
  await expect(extra.getByRole('listitem')).toHaveCount(0);
  await expect(dps(page)).toHaveText('764');
});

test('without a stat or a number nothing is added, and a stat that is not in the list says so', async ({page}) => {
  await open(page, 'review');
  await mode(page, 'Advanced');
  const extra = part(page, 'Extra stats'), add = extra.getByRole('button', {name: 'Add stat'});
  await add.click();
  await expect(extra.getByRole('alert')).toHaveText('Write a stat and a number first.');
  await extra.getByRole('combobox', {name: 'Stat'}).fill('Food');
  await extra.getByRole('textbox', {name: 'Number'}).fill('lots');
  await add.click();
  await expect(extra.getByRole('alert')).toBeVisible();
  await expect(extra.getByRole('listitem')).toHaveCount(0);
  await extra.getByRole('textbox', {name: 'Number'}).fill('5');
  await add.click();
  await expect(extra.getByRole('alert')).toHaveCount(0);
  await expect(extra.getByRole('listitem')).toContainText('Not in the list of stats, so it may count for nothing.');
});

test('notes survive a reload and show on the shared page', async ({page}) => {
  await open(page, 'review');
  await mode(page, 'Advanced');
  const notes = part(page, 'Notes').getByRole('textbox', {name: 'Notes'});
  await expect(notes).toHaveValue(/^Ragnarök executes/);
  await notes.fill('Get the boots first.');
  // Closing the page is enough. The field need not lose the focus first.
  await page.reload();
  await expect(notes).toHaveValue('Get the boots first.');
  await part(page, 'Share this build').getByRole('button', {name: 'Copy build page link'}).click();
  await expect(part(page, 'Share this build').getByRole('button', {name: 'Link copied'})).toBeVisible();
  await page.goto(await page.evaluate(() => navigator.clipboard.readText()));
  await expect(main(page)).toContainText('Get the boots first.');
});

test('undo brings the old notes back', async ({page}) => {
  await open(page, 'review');
  await mode(page, 'Advanced');
  const notes = part(page, 'Notes').getByRole('textbox', {name: 'Notes'});
  await notes.fill('Mine');
  await notes.blur();
  await main(page).getByRole('button', {name: 'Undo', exact: true}).click();
  await expect(notes).toHaveValue(/^Ragnarök executes/);
});

test('the review names the elixirs in Simple too, and leads to where they change', async ({page}) => {
  await open(page, 'review');
  await expect(part(page, 'Elixirs').getByRole('img')).toHaveCount(2);
  await expect(part(page, 'Elixirs').getByRole('img', {name: "Duelist's Edge Elixir"})).toBeVisible();
  await expect(part(page, 'All elixirs')).toHaveCount(0);
  await part(page, 'Elixirs').getByRole('link', {name: 'Change in Advanced'}).click();
  await expect(part(page, 'All elixirs')).toBeInViewport();
  await open(page, 'review', {change: NONE});
  await mode(page, 'Simple');
  await expect(part(page, 'Passives')).toBeVisible();
  await expect(part(page, 'Elixirs')).toHaveCount(0);
});

test('Advanced moves nothing that Simple shows', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('sb:results', '{"simple":true,"advanced":true}'));
  await open(page, 'review');
  await expect(dps(page)).toHaveText('764');
  const places = () => main(page).getByRole('region').evaluateAll(all => Object.fromEntries(all.map(e => { const {x, y, width, height} = e.getBoundingClientRect(); return [document.getElementById(e.getAttribute('aria-labelledby') ?? '')?.textContent ?? e.getAttribute('aria-label'), [x, y, width, height].map(Math.round)]; })));
  const simple = await places();
  await mode(page, 'Advanced');
  await expect(part(page, 'All elixirs')).toBeVisible();
  // The details end where the page of Simple ends, since their last links stand at the bottom.
  const advanced = await places();
  for (const name of ['How it plays', 'Gear', 'Bloodripper skills', 'Berserker skills', 'Spells', 'Passives', 'Elixirs', 'Share this build', 'Fix these first', 'What it costs']) expect(advanced[name], name).toEqual(simple[name]);
});

test('the Discord messages can be read before they are copied', async ({page}) => {
  await open(page, 'review', {n: 14});
  await mode(page, 'Advanced');
  await part(page, 'Compare and share').getByRole('button', {name: 'Read the Discord text'}).click();
  const window = page.getByRole('dialog', {name: 'The text for Discord'}), boxes = window.getByRole('textbox');
  await expect(boxes.first()).toHaveValue(/Bleed and execute/);
  const count = await boxes.count(), texts = await boxes.evaluateAll(all => all.map(e => (e as HTMLTextAreaElement).value));
  expect(count).toBeGreaterThan(1);
  expect(texts.every(t => t.length <= 2000)).toBe(true);
  await window.getByRole('button', {name: 'Copy message 2'}).click();
  await expect(window.getByRole('button', {name: 'Copied'})).toBeVisible();
  expect(await page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll('\r\n', '\n'))).toBe(texts[1]);
});

for (const width of [320, 390, 1000, 1280, 1440, 1920]) test(`nothing scrolls sideways at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  await open(page, 'review', {change: "b.stacks['Pet: Tiger'] = 1; b.extra.push({attr: 'Attack damage', op: 'x', v: 0.2})"});
  await mode(page, 'Advanced');
  await expect(part(page, 'Extra stats').getByRole('listitem')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const small = await page.locator('main :is(button, input, a, select, textarea):visible').evaluateAll((all, least) => all.filter(e => e.getBoundingClientRect().height < least).map(e => e.outerHTML.slice(0, 90)), width > 999 ? 0 : 39.5);
  expect(small).toEqual([]);
});

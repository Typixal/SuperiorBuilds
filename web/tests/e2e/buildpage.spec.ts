import {expect, test, type Page} from '@playwright/test';
import {dps, main} from './open';

const part = (page: Page, name: string) => main(page).getByRole('region', {name, exact: true});
const title = (page: Page) => page.getByRole('heading', {level: 1});
const copied = (page: Page) => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll('\r\n', '\n'));
type Engine = typeof import('../../src/engine/client');
/** The address of a build someone sends. `change` is code that gets the build as `b`. */
async function link(page: Page, n = 0, change = '') {
  await page.goto('/no/such/page');
  return page.evaluate(async ([n, change]) => {
    const engine: Engine = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`), b = await engine.readyBuild(n as number);
    new Function('b', change as string)(b);
    return `/shared#${(await engine.exportBuild(b)).code}`;
  }, [n, change] as const);
}
const openBuild = (page: Page) => page.evaluate(() => {
  const {build, id} = JSON.parse(sessionStorage.getItem('sb:open')!);
  return build ?? JSON.parse(localStorage.getItem(`build:${id}`)!).build;
});
test.use({permissions: ['clipboard-read', 'clipboard-write']});

test('a ready build shows everything in it', async ({page}) => {
  await page.goto('/builds/execution-chain');
  await expect(title(page)).toHaveText('Execution chain');
  await expect(page).toHaveTitle(/^Execution chain/);
  await expect(main(page)).toContainText('Class pair');
  await expect(main(page)).toContainText('At 10 stacks that is 40%.');
  await expect(main(page)).toContainText(/764\s*DPS on a training dummy/);
  await expect(main(page)).toContainText('Costs 131 class points, 30 passive points, 1 Power');
  await expect(part(page, 'Good at').getByRole('listitem')).toHaveCount(2);
  await expect(part(page, 'Watch out for').getByRole('listitem')).toHaveCount(1);
  const gear = part(page, 'Gear').getByRole('listitem');
  await expect(gear).toHaveCount(17);
  await expect(gear.first()).toHaveText(/Weapon\s*Diamond War Sickle\s*Mythic: Ballast Gem, Brawler's Gem, Gem of the Ravenous Blood Lord/);
  await expect(part(page, 'Skills')).toContainText(/Bloodripper\s*14 skills/);
  await expect(part(page, 'Skills').getByRole('listitem').filter({hasText: 'Hati'})).toHaveText(/Hati\s*Rank 3\s*Fenrir, Týr/);
  await expect(part(page, 'Spells').getByRole('listitem').first()).toHaveText(/Blood Slash\s*Level 5/);
  await expect(part(page, 'Passives').getByRole('listitem').first()).toContainText('60% more melee and non-spell projectile damage.');
  await expect(part(page, 'Elixirs').getByRole('listitem')).toHaveCount(2);
  await expect(part(page, 'Where the damage comes from').getByRole('listitem')).toHaveText([/Diamond War Sickle\s*92%/, /Harvest\s*5%/, /Blood Needles\s*2%/, /Blood Slash\s*Under 1%/]);
  await expect(part(page, 'How it plays').getByRole('meter')).toHaveCount(6);
  await expect(main(page).getByRole('link', {name: 'Get the commands to test it'})).toHaveAttribute('href', '/commands?build=execution-chain');
  await expect(main(page).getByRole('link', {name: 'Berserker'})).toHaveAttribute('href', '/classes/berserker');
  await expect(main(page).getByRole('link', {name: 'All builds'})).toHaveAttribute('href', '/builds');
});

test('all four classes show, with weapon mastery and a class without skills', async ({page}) => {
  await page.goto('/builds/bleed-and-execute');
  for (const name of ['Bloodripper', 'Berserker', 'Kensei', 'Vampire']) {
    await expect(main(page).getByRole('link', {name, exact: true})).toBeVisible();
    await expect(part(page, 'Skills').getByRole('heading', {name})).toBeVisible();
  }
  await expect(part(page, 'Skills')).toContainText(/Weapon mastery: \w+/);
  await expect(part(page, 'Skills')).toContainText(/Vampire\s*No skills/);
});

test('a build without classes leaves out what it does not have', async ({page}) => {
  await page.goto('/builds/acupuncture-start-17-points');
  await expect(title(page)).toHaveText('Acupuncture (start, 17 points)');
  await expect(main(page)).toContainText('Costs 10 passive points');
  await expect(part(page, 'Skills')).toHaveCount(0);
  await expect(part(page, 'About').locator('img'), 'no pictures of a class').toHaveCount(0);
  expect((await part(page, 'About').boundingBox())!.height, 'and no empty band in their place').toBeLessThan(240);
  await expect(part(page, 'Elixirs')).toHaveCount(0);
  await expect(part(page, 'Spells')).toBeVisible();
});

test('the pictures are as high for one class as for two', async ({page}) => {
  const height = async (slug: string) => {
    await page.goto(`/builds/${slug}`);
    await expect(part(page, 'About')).toBeVisible();
    // Lines have another height until the font of the site is there.
    await page.evaluate(() => document.fonts.ready);
    const about = (await part(page, 'About').boundingBox())!, over = (await part(page, 'About').getByText(/^(Class pair|Guide build)$/).boundingBox())!;
    return Math.round(over.y - about.y);
  };
  expect(await height('acupuncture-mid-100-points')).toBe(await height('execution-chain'));
});

test('"Open in the Builder" makes a copy', async ({page}) => {
  await page.goto('/builds/venom-crit-duelist');
  await main(page).getByRole('button', {name: 'Open in the Builder'}).click();
  await expect(page).toHaveURL('/build/gear');
  await expect(dps(page)).toHaveText('230');
  const first = await openBuild(page);
  expect(first).toMatchObject({name: 'Venom crit duelist', classes: [{id: 'kensei'}, {}, {}, {}]});
  await page.goto('/builds/venom-crit-duelist');
  await main(page).getByRole('button', {name: 'Open in the Builder'}).click();
  await expect(page).toHaveURL('/build/gear');
  expect((await openBuild(page)).id).not.toBe(first.id);
});

test('"Copy link" copies the address, and "Copy for Discord" each message in turn', async ({page}) => {
  await page.goto('/builds/execution-chain');
  await main(page).getByRole('button', {name: 'Copy link'}).click();
  await expect(main(page).getByRole('button', {name: 'Link copied'})).toBeVisible();
  expect(await copied(page)).toBe(`${new URL(page.url()).origin}/builds/execution-chain`);
  await main(page).locator('button:not([aria-disabled=true])', {hasText: 'Copy for Discord'}).click();
  await expect(main(page)).toContainText('Message 1 of 2 is copied. Paste it in Discord, then copy the next one.');
  const first = await copied(page);
  await main(page).getByRole('button', {name: 'Copy message 2 of 2'}).click();
  await expect(main(page)).toContainText('Message 2 of 2 is copied.');
  expect(await copied(page)).not.toBe(first);
});

test('without the engine the page still shows the build and copies its link', async ({page}) => {
  await page.route('**/engine.wasm', route => route.abort());
  await page.goto('/builds/execution-chain');
  await expect(part(page, 'Gear').getByRole('listitem')).toHaveCount(17);
  await main(page).getByRole('button', {name: 'Copy link'}).click();
  await expect(main(page).getByRole('button', {name: 'Link copied'})).toBeVisible();
  await main(page).getByRole('button', {name: 'Open in the Builder'}).click();
  await expect(main(page).getByRole('alert').first()).not.toBeEmpty();
});

test('an address without a build says so', async ({page}) => {
  await page.goto('/builds/no-such-build');
  await expect(title(page)).toHaveText('Build not found');
});

test('a build from a link is the same page, read only, with the notes of the sender', async ({page}) => {
  const address = await link(page, 0, "b.name = 'From a friend'; b.notes = 'Use it on packs.\\nNot on bosses.'; b.target = {name: 'Boss', health: 1000, armor: 30, count: 1}; b.spells.length = 2");
  await page.goto(address);
  await expect(title(page)).toHaveText('From a friend');
  await expect(main(page)).toContainText('Someone sent you this build');
  await expect(main(page)).toContainText('Not on bosses.');
  await expect(main(page)).toContainText('DPS against Boss');
  await expect(part(page, 'Gear').getByRole('listitem')).toHaveCount(17);
  await expect(part(page, 'Spells').getByRole('listitem')).toHaveCount(2);
  await expect(part(page, 'How it plays').getByRole('meter')).toHaveCount(6);
  await expect(main(page).getByRole('link', {name: /commands/})).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('sb:open')), 'looking opens nothing').toBeNull();
  await main(page).getByRole('button', {name: 'Copy link'}).click();
  await expect(main(page).getByRole('button', {name: 'Link copied'})).toBeVisible();
  expect(await copied(page)).toContain('/shared#SB1-');
  await main(page).getByRole('button', {name: 'Make my own copy'}).click();
  await expect(page).toHaveURL('/build/review');
  expect(await openBuild(page)).toMatchObject({name: 'From a friend', notes: 'Use it on packs.\nNot on bosses.'});
});

test('a build with nothing in it can be shared too', async ({page}) => {
  const address = await link(page, 0, "Object.assign(b, {name: '', notes: '', classes: [], spells: [], passives: [], elixirs: [], curios: []}); for (const g of [b.weapon, b.offhand, ...b.armor]) Object.assign(g, {item: '', parts: null, gems: []})");
  await page.goto(address);
  await expect(title(page)).toHaveText('No name');
  await expect(part(page, 'Gear')).toContainText('No gear in this build.');
});

test('what this version does not know is listed', async ({page}) => {
  await page.goto(await link(page, 0, "b.armor[0].item = 'gone:helmet'"));
  await expect(title(page)).toHaveText('Execution chain');
  await expect(part(page, 'Left out').getByRole('listitem')).toHaveCount(1);
  await expect(part(page, 'Gear').getByRole('listitem')).toHaveCount(16);
});

test('another link in the same tab shows the other build', async ({page}) => {
  const [one, two] = [await link(page, 0), await link(page, 14)];
  await page.goto(one);
  await expect(title(page)).toHaveText('Execution chain');
  await page.evaluate(to => { location.hash = to.split('#')[1]!; }, two);
  await expect(title(page)).toContainText('Bleed and execute');
});

test('a link that is cut off leads to Import', async ({page}) => {
  const address = await link(page);
  await page.goto(address.slice(0, 200));
  await expect(title(page)).toHaveText('Shared build');
  await expect(main(page)).toContainText('This build code is damaged.');
  await expect(main(page).getByRole('link', {name: 'Import a build'})).toHaveAttribute('href', '/build/start/import');
});

test('the name of a skill is never broken inside a word', async ({page}) => {
  await page.goto('/builds/greater-lightning-beam-epic');
  for (const name of ['Jörmungandr', 'Runic Transfiguration']) {
    const word = part(page, 'Skills').getByText(name, {exact: true});
    expect(await word.evaluate(e => { const r = document.createRange(), t = e.firstChild!, last = t.textContent!.split(' ').at(-1)!; r.setStart(t, t.textContent!.length - last.length); r.setEnd(t, t.textContent!.length); return r.getClientRects().length; }), name).toBe(1);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('the buttons come first, then the reasons, and nothing is left out', async ({page}) => {
    await page.goto('/builds/execution-chain');
    await expect(main(page).getByRole('button', {name: 'Open in the Builder'})).toBeInViewport({ratio: 1});
    await expect(main(page)).toContainText('Costs 131 class points, 30 passive points, 1 Power');
    await expect(main(page).getByRole('heading', {level: 2})).toHaveText(['Why it works', 'Good at', 'Watch out for', 'How it plays', 'Where the damage comes from', 'Gear', 'Skills', 'Spells', 'Passives', 'Elixirs']);
  });
});

test('pets and extra stats that count in the damage of a shared build show too', async ({page}) => {
  await page.goto(await link(page, 0, "b.stacks['Pet: Crow'] = 1; b.extra.push({attr: 'Armor', op: '+', v: 5})"));
  await expect(part(page, 'Pets')).toContainText('Crow');
  await expect(part(page, 'Extra stats')).toContainText('+5 Armor');
  await page.goto('/builds/execution-chain');
  await expect(part(page, 'Elixirs')).toBeVisible();
  await expect(part(page, 'Pets')).toHaveCount(0);
  await expect(part(page, 'Extra stats')).toHaveCount(0);
});

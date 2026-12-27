import {expect, test, type Page} from '@playwright/test';

const chosen = (page: Page) => page.getByRole('complementary', {name: 'Chosen class'});
const classes = (page: Page) => page.getByRole('region', {name: 'Classes'}).getByRole('button');
const code = (page: Page, change: string = 'b => b') => page.evaluate(async change => {
  const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
  return (await engine.exportBuild((0, eval)(change)(await engine.readyBuild(0)))).code;
}, change);
const openBuild = (page: Page) => page.evaluate(() => {
  const {build, id} = JSON.parse(sessionStorage.getItem('sb:open')!);
  return build ?? JSON.parse(localStorage.getItem(`build:${id}`)!).build;
});

test('from the home page to a build as Bloodripper', async ({page}) => {
  await page.goto('/');
  await page.getByRole('link', {name: 'Start a build'}).click();
  await expect(page.getByRole('link', {name: /Carry on with/})).toHaveCount(0);
  await page.getByRole('link', {name: /^Class See/}).click();
  await expect(classes(page)).toHaveCount(24);
  await classes(page).filter({hasText: 'Vampire'}).click();
  await expect(chosen(page).getByRole('heading', {level: 2})).toHaveText('Vampire');
  await classes(page).filter({hasText: 'Bloodripper'}).click();
  await expect(chosen(page)).toContainText('Kills any non-boss outright through Reap');
  await expect(chosen(page)).toContainText('Starter build: Bleed and execute');
  await chosen(page).getByRole('button', {name: 'Start as Bloodripper'}).click();
  await expect(page).toHaveURL('/build/class');
  expect(await openBuild(page)).toMatchObject({name: 'Bleed and execute', classes: [{id: 'bloodripper'}, {}, {}, {}]});
  await page.goto('/build/start');
  await expect(page.getByRole('link', {name: /Carry on with\s*Bleed and execute/})).toContainText(/781\s*DPS/);
});

test('a blank build has the main class and nothing else', async ({page}) => {
  await page.goto('/build/start');
  await page.getByRole('link', {name: /^Blank build/}).click();
  await classes(page).filter({hasText: 'Holy acrobat'}).click();
  await expect(chosen(page)).toContainText('Starts empty');
  await chosen(page).getByRole('button', {name: 'Start blank as Monk'}).click();
  await expect(page).toHaveURL('/build/class');
  const build = await openBuild(page);
  expect(build).toMatchObject({name: 'New Monk build', classes: [{id: 'monk', skills: {}, picks: [], mastery: []}], spells: [], passives: [], small: {}});
  const gear = [build.weapon, build.offhand, ...build.armor, ...build.curios.map((c: {gear: object}) => c.gear)];
  expect(gear.length).toBeGreaterThan(10);
  expect(gear.every(g => !g.item && !g.parts)).toBe(true);
});

test('a playstyle leaves the classes that play that way', async ({page}) => {
  await page.goto('/build/start/playstyle');
  const filters = page.getByRole('group', {name: 'Playstyle'}).getByRole('button');
  await expect(filters).toHaveCount(12);
  await expect(filters.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(filters.first()).toContainText('MeleeFight up close16');
  await expect(classes(page)).toHaveCount(16);
  await filters.filter({hasText: 'Tank'}).click();
  await expect(classes(page)).toHaveText([/^Guardian/, /^Juggernaut/]);
  await expect(chosen(page).getByRole('heading', {level: 2}), 'the first of them, since Bloodripper is no tank').toHaveText('Guardian');
  await page.reload();
  await expect(classes(page)).toHaveCount(2);
});

test('weapons are sorted by name and filtered by kind', async ({page}) => {
  await page.goto('/build/start/weapon');
  await expect(classes(page)).toHaveCount(24);
  await expect(classes(page).first()).toContainText('Chain BladeReaperSupporters only');
  await page.getByRole('group', {name: 'Weapon'}).getByRole('button', {name: 'Guns'}).click();
  await expect(classes(page)).toHaveText([/^FlintlockPirate/, /^ShotgunPlague Doctor/, /^Six Shooter or Clockwork RifleGunslinger/]);
});

test('import shows what it found before it opens', async ({page}) => {
  await page.goto('/build/start/import');
  const box = page.getByRole('textbox', {name: 'Build code or Discord message'}), result = page.getByRole('region', {name: 'Result'});
  await expect(result).toContainText('Your build shows up here');
  await box.fill(`Look at this!\n${await code(page)}\nNice, right?`);
  await expect(result.getByRole('heading')).toHaveText('Execution chain');
  await expect(result).toContainText('Bloodripper and Berserker');
  await expect(result).toContainText(/764\s*DPS/);
  await expect(result).toContainText('22 skills, 17 pieces of gear, 5 spells and 3 passives.');
  expect(await page.evaluate(() => sessionStorage.getItem('sb:open'))).toBeNull();
  await result.getByRole('button', {name: 'Open build'}).click();
  await expect(page).toHaveURL('/build/review');
  expect((await openBuild(page)).name).toBe('Execution chain');
});

test('import explains bad text, and the newest text wins', async ({page}) => {
  await page.goto('/build/start/import');
  const box = page.getByRole('textbox'), result = page.getByRole('region', {name: 'Result'}), good = await code(page);
  await box.fill('hello');
  await expect(result).toContainText('That did not work');
  await expect(result).toContainText('No build code found. It starts with SB1-.');
  await box.fill(good.slice(0, 300));
  await expect(result).toContainText('This build code is damaged. Copy the whole code and try again.');
  await box.fill(good);
  await box.fill('hello again');
  await expect(result).toContainText('No build code found');
  await page.waitForTimeout(400);
  await expect(result.getByRole('button', {name: 'Open build'})).toHaveCount(0);
  await page.getByRole('button', {name: 'Clear'}).click();
  await expect(box).toHaveValue('');
  await expect(box).toBeFocused();
  await page.getByRole('button', {name: 'Try an example code'}).click();
  await expect(box).toHaveValue(/^SB1-/);
  await expect(result.getByRole('heading')).toHaveText('Execution chain');
});

test('when the engine cannot start, starting says so', async ({page}) => {
  await page.route('**/engine.wasm', route => route.abort());
  await page.goto('/build/start/class');
  await chosen(page).getByRole('button', {name: 'Start as Bloodripper'}).click();
  await expect(chosen(page).getByRole('alert')).not.toBeEmpty();
  await expect(chosen(page).getByRole('button', {name: 'Start as Bloodripper'})).toBeEnabled();
});

/** Notes when a picture starts to fade, and in which card. */
const watchFades = (page: Page, time: number) => page.evaluate(time => new Promise<{card: number; at: number}[]>(done => {
  const fades: {card: number; at: number}[] = [], cards = [...document.querySelectorAll('[data-faces]')];
  const watch = new MutationObserver(all => { for (const {target} of all) fades.push({card: cards.findIndex(c => c.contains(target)), at: performance.now()}); });
  for (const card of cards) watch.observe(card, {subtree: true, attributes: true, attributeFilter: ['data-shown']});
  setTimeout(() => done(fades), time);
}), time);

test('the three pictures fade in turns, one at a time', async ({page}) => {
  await page.goto('/build/start');
  await expect(page.locator('[data-faces] [data-shown]')).toHaveCount(3);
  const names = () => page.locator('[data-faces] [data-shown=true] b, [data-faces] > :first-child b').allTextContents(), before = await names();
  const fades = await watchFades(page, 6500);
  expect(fades.length).toBeGreaterThanOrEqual(4);
  for (const [n, fade] of fades.entries()) if (n) {
    expect(fade.card).toBe((fades[n - 1]!.card + 1) % 3);
    expect(fade.at - fades[n - 1]!.at, 'the one before has finished').toBeGreaterThan(900);
  }
  expect(await names()).not.toEqual(before);
});

test('with reduced motion the pictures stay', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.goto('/build/start');
  await expect(page.locator('[data-faces] [data-shown]')).toHaveCount(3);
  expect(await watchFades(page, 3500)).toEqual([]);
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('the chosen class stays in reach above the tab bar', async ({page}) => {
    await page.goto('/build/start/class');
    const start = page.getByRole('button', {name: 'Start as Bloodripper'}), bar = page.getByRole('navigation', {name: 'Main, on phones'});
    await expect(start).toBeInViewport({ratio: 1});
    const [a, b] = [(await start.boundingBox())!, (await bar.boundingBox())!];
    expect(a.y + a.height).toBeLessThan(b.y);
    await classes(page).filter({hasText: 'Spellblade'}).click();
    await expect(page.getByRole('button', {name: 'Start as Spellblade'})).toBeInViewport({ratio: 1});
    await page.evaluate(() => scrollTo(0, 1e5));
    const last = (await classes(page).last().boundingBox())!, box = (await chosen(page).boundingBox())!;
    expect(last.y + last.height, 'the last class is not covered').toBeLessThanOrEqual(box.y);
  });
});

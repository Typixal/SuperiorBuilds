import {expect, test, type Page} from '@playwright/test';

/** Opens a ready build, as if the tab had it open before. `change` is code that gets the build as `b`. */
async function open(page: Page, step: string, n = 0, change = '') {
  await page.goto('/no/such/page');
  await page.evaluate(async ([n, change]) => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    const b = {...await engine.readyBuild(n as number), id: 'test'};
    new Function('b', change as string)(b);
    sessionStorage.setItem('sb:open', JSON.stringify({build: b}));
  }, [n, change] as const);
  await page.goto(`/build/${step}`);
}
const results = (page: Page) => page.getByRole('region', {name: 'Results'});
const dps = (page: Page) => results(page).getByTestId('dps');
const frame = (page: Page) => page.getByRole('region', {name: 'Build', exact: true});
const main = (page: Page) => page.getByRole('main');
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('build:test') ?? 'null')?.build);
const accent = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--c').toLowerCase());
const STEPS = [['class', 'Class'], ['skills', 'Skills'], ['gear', 'Gear'], ['spells', 'Spells'], ['passives', 'Passives'], ['review', 'Review']] as const;

test('every step opens directly', async ({page}) => {
  for (const [step, title] of STEPS) {
    await open(page, step);
    await expect(page.getByRole('heading', {level: 1})).toHaveText('Execution chain');
    await expect(page.getByRole('heading', {level: 2, name: title, exact: true}).first()).toBeVisible();
    await expect(page.getByRole('navigation', {name: 'Build steps'}).locator('[aria-current=step]')).toContainText(title);
    await expect(dps(page)).toHaveText('764');
  }
});

test('without an open build the steps lead to the start', async ({page}) => {
  for (const [step] of STEPS) {
    await page.goto(`/build/${step}`);
    await expect(page).toHaveURL('/build/start');
  }
});

test('the steps say what is in the build and lead on', async ({page}) => {
  await open(page, 'class');
  const steps = page.getByRole('navigation', {name: 'Build steps'});
  await expect(steps.getByRole('link')).toHaveText([/Class/, /Skills\s*22 learned/, /Gear\s*17 equipped/, /Spells\s*5 added/, /Passives\s*3 taken/, /Review/]);
  await main(page).getByRole('link', {name: 'Next: skills'}).click();
  await expect(page).toHaveURL('/build/skills');
  await expect(steps.getByRole('link').first()).toContainText('2 picked');
  await main(page).getByRole('link', {name: 'Back'}).click();
  await expect(page).toHaveURL('/build/class');
});

test('the result bar holds the main numbers, and opens in full', async ({page}) => {
  await open(page, 'class');
  await expect(results(page)).toContainText('Diamond War Sickle');
  await expect(results(page)).toContainText('92% of damage');
  await expect(results(page)).toContainText(/32\.5\s*health\s*13\s*armor\s*33%\s*dodge/);
  await expect(results(page).getByText('1 Charm slot more than the pack gives.')).toHaveCount(0);
  await results(page).getByRole('button', {name: '2 to fix'}).click();
  await expect(results(page).getByText('1 Charm slot more than the pack gives.')).toBeVisible();
  await results(page).getByRole('button', {name: 'Shrink to bar'}).click();
  await expect(results(page).getByRole('button', {name: 'Full results'})).toBeVisible();
  await main(page).getByRole('radio', {name: 'Advanced'}).click();
  await expect(results(page).getByRole('heading', {name: 'Where the damage comes from'})).toBeVisible();
  await page.reload();
  await expect(main(page).getByRole('radio', {name: 'Advanced'})).toBeChecked();
});

test('the accent follows the main class, or the class that is looked at', async ({page}) => {
  await open(page, 'class');
  await expect(frame(page).getByRole('button', {name: 'Bloodripper'})).toHaveAttribute('aria-pressed', 'true');
  expect(await accent(page)).toBe('#f16c83');
  await frame(page).getByRole('button', {name: 'Berserker'}).click();
  await expect.poll(() => accent(page)).toBe('#eb7838');
  await expect(main(page).getByRole('region', {name: 'Details'}).getByRole('heading', {name: 'Berserker'})).toBeVisible();
  await main(page).getByRole('link', {name: 'Next: skills'}).click();
  await expect(main(page).getByRole('radio', {name: /Berserker/})).toBeChecked();
  await page.getByRole('link', {name: 'Commands'}).first().click();
  await expect.poll(() => accent(page)).toBe('#6cc4ff');
});

test('a build with four classes shows all of them', async ({page}) => {
  await open(page, 'class', 14);
  const names = ['Bloodripper', 'Berserker', 'Kensei', 'Vampire'];
  await expect(frame(page).getByRole('group', {name: 'Classes'}).getByRole('button')).toHaveText(names);
  await expect(main(page).getByRole('group', {name: 'Classes in this build'}).getByRole('button', {name: /class/})).toHaveText([/Main class\s*Bloodripper/, /Second class\s*Berserker/, /Third class\s*Kensei/, /Fourth class\s*Vampire/, /Add a class\s*Needs 7 Power/]);
  await main(page).getByRole('link', {name: 'Next: skills'}).click();
  await expect(main(page).getByRole('radiogroup', {name: 'Class'}).getByRole('radio')).toHaveText([/Bloodripper\s*14 of 14/, /Berserker\s*8 of 14/, /Kensei\s*5 of 11/, /Vampire\s*0 of 13/]);
});

test('eight classes and the same class twice all show', async ({page}) => {
  await open(page, 'class', 14, `for (const id of ['monk', 'pirate', 'bloodripper', 'reaper']) b.classes.push({id, skills: {}, picks: [], mastery: []})`);
  await expect(frame(page).getByRole('group', {name: 'Classes'}).getByRole('button')).toHaveCount(8);
  await expect(main(page).getByRole('group', {name: 'Classes in this build'}).getByRole('button', {name: /Bloodripper/})).toHaveCount(2);
  await frame(page).getByRole('button', {name: 'Bloodripper'}).last().click();
  await main(page).getByRole('link', {name: 'Next: skills'}).click();
  await expect(main(page).getByRole('radio', {name: /Bloodripper/}).last()).toBeChecked();
  await expect(main(page).getByRole('radio', {name: /Bloodripper/}).last()).toContainText('0 of 14');
});

test('a class the site does not show stays in the build and can be removed', async ({page}) => {
  await open(page, 'class', 0, `b.classes.push({id: 'paladin', skills: {}, picks: [], mastery: []})`);
  await expect(main(page)).not.toContainText('Paladin');
  await main(page).getByRole('button', {name: /Third class/}).click();
  await main(page).getByRole('button', {name: 'Remove this class'}).click();
  await expect(frame(page).getByRole('group', {name: 'Classes'}).getByRole('button')).toHaveCount(2);
});

test('adding and removing a class changes the cost, and undo brings it back', async ({page}) => {
  await open(page, 'class');
  const cost = main(page).getByRole('region', {name: 'What it costs'}), classes = frame(page).getByRole('group', {name: 'Classes'}).getByRole('button');
  await expect(cost).toContainText(/131\s*class points/);
  await expect(cost).toContainText(/1\s*Power/);
  const conjurer = main(page).getByRole('button', {name: /^Conjurer Crimson/});
  await expect(conjurer).toContainText(/[+-±]\d+/);
  const gain = (await conjurer.textContent())!.match(/([+±-]\d+)$/)![1]!;
  await conjurer.click();
  await expect(results(page)).toContainText(`${gain} with Conjurer`);
  await expect(results(page)).toContainText('Was 764');
  await expect(conjurer).toContainText('In build');
  await expect(cost).toContainText(/3\s*Power/);
  expect(await saved(page), 'a trial is not saved').toBeUndefined();
  await results(page).getByRole('button', {name: 'Undo'}).click();
  await expect(classes).toHaveCount(2);
  await expect(cost).toContainText(/131\s*class points/);

  await conjurer.click();
  await main(page).getByRole('link', {name: 'Next: skills'}).click();
  await expect(main(page).getByRole('radio', {name: /Conjurer\s*14 of 14/})).toBeVisible();
  await expect.poll(async () => (await saved(page))?.classes.length).toBe(3);

  await main(page).getByRole('link', {name: 'Back'}).click();
  await classes.filter({hasText: 'Conjurer'}).click();
  await main(page).getByRole('button', {name: 'Remove this class'}).click();
  await expect(cost).toContainText(/131\s*class points/);
  await page.keyboard.press('Control+z');
  await expect(classes).toHaveCount(3);
  await page.keyboard.press('Control+y');
  await expect(classes).toHaveCount(2);
});

test('another class can become the main one', async ({page}) => {
  await open(page, 'class');
  await main(page).getByRole('button', {name: /Second class/}).click();
  await main(page).getByRole('button', {name: 'Make it the main class'}).click();
  await expect(main(page).getByRole('button', {name: /Main class/})).toContainText('Berserker');
  await expect(main(page).getByRole('heading', {name: 'Pairs well with Berserker'})).toBeVisible();
});

test('a pair that only the other class names shows once that class is in the build', async ({page}) => {
  await open(page, 'class');
  const pairs = main(page).getByRole('region', {name: 'Pairs well with Bloodripper'}).getByRole('button');
  await expect(pairs).toHaveText([/^Berserker.*In build$/, /^Vampire/, /^Plague Doctor/, /^Conjurer/, 'See all 24 classes']);
});

test('all 24 classes can be added', async ({page}) => {
  await open(page, 'class');
  await main(page).getByRole('button', {name: 'See all 24 classes'}).click();
  const all = main(page).getByRole('region', {name: 'All 24 classes'});
  await expect(all.getByRole('button', {pressed: true})).toHaveText([/Berserker/, /Bloodripper/]);
  await all.getByRole('button', {name: /^Monk/}).click();
  await expect(results(page)).toContainText('with Monk');
});

test('ranks can be set, and pressing the current one takes one off', async ({page}) => {
  await open(page, 'skills');
  const details = main(page).getByRole('region', {name: 'Details'}), rank = (n: number) => details.getByRole('button', {name: `rank ${n}`, exact: false});
  const flesh = main(page).getByRole('button', {name: /^Ripping Flesh (Rank|Not)/});
  await expect(details.getByRole('heading', {name: 'Ripping Flesh'})).toBeVisible();
  await expect(details).toContainText('+370 DPS');
  await rank(5).click();
  await expect(flesh).toContainText('Rank 4');
  await expect(rank(4)).toHaveAttribute('aria-pressed', 'true');
  await expect(rank(5)).toHaveAttribute('aria-pressed', 'false');
  await expect(details).toContainText('Rank 5 costs 3 class points.');
  await rank(1).click();
  await rank(1).click();
  await expect(flesh).toContainText('Not learned');
  await expect(dps(page)).toHaveText('394');
  await page.keyboard.press('Control+z');
  await expect(flesh).toContainText('Rank 1');
  await expect(dps(page)).toHaveText('764');
  await expect.poll(async () => (await saved(page))?.classes[0].skills['Ripping Flesh']).toBe(1);
  await main(page).getByRole('button', {name: /^Reap/}).click();
  await expect(details).toContainText('Not in the DPS number.');
  await expect(main(page)).toContainText('Uses 5; Boss damage 5% of the target\'s Max Health; Cooldown 60s');
});

test('a choice in a skill and a mastery pick change the build, and undo brings each back', async ({page}) => {
  await open(page, 'skills');
  await main(page).getByRole('radio', {name: /Berserker/}).click();
  await main(page).getByRole('button', {name: /^Hati/}).click();
  const choice = main(page).getByRole('group', {name: 'Pick one, from rank 1'}), picks = async () => (await saved(page))?.classes[1].picks.filter((p: string) => p.startsWith('Hati'));
  await expect(choice.getByRole('button', {name: /^Fenrir/})).toHaveAttribute('aria-pressed', 'true');
  await choice.getByRole('button', {name: /^Fenrir/}).click();
  await expect(choice.getByRole('button', {pressed: true})).toHaveCount(0);
  await expect.poll(picks).toEqual(['Hati|Týr']);
  await page.keyboard.press('Control+z');
  await expect(choice.getByRole('button', {name: /^Fenrir/})).toHaveAttribute('aria-pressed', 'true');

  await main(page).getByRole('radio', {name: /Bloodripper/}).click();
  const mastery = main(page).getByRole('region', {name: 'Weapon mastery'});
  await expect(mastery.getByRole('button')).toHaveCount(10);
  await mastery.getByRole('button', {name: /^Keen Edge/}).click();
  await expect(mastery.getByRole('button', {name: /^Keen Edge/})).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await saved(page))?.classes[0].mastery).toEqual([0, 1]);
  await main(page).getByRole('button', {name: 'Undo', exact: true}).first().click();
  await expect(mastery.getByRole('button', {pressed: true})).toHaveCount(0);
});

test('all skills at once', async ({page}) => {
  await open(page, 'skills');
  await main(page).getByRole('button', {name: 'Clear skills'}).click();
  await expect(main(page).getByRole('radio', {name: /Bloodripper/})).toContainText('0 of 14');
  await main(page).getByRole('button', {name: 'All to rank 5'}).click();
  await expect(main(page).getByRole('button', {name: /Rank 5$/})).toHaveCount(14);
});

test('the build can be renamed', async ({page}) => {
  await open(page, 'class');
  await page.getByRole('button', {name: 'Rename'}).click();
  const box = page.getByRole('textbox', {name: 'Build name'});
  await expect(box).toBeFocused();
  await box.fill('My chain');
  await box.press('Enter');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('My chain');
  await expect.poll(async () => (await saved(page))?.name).toBe('My chain');
  await page.getByRole('button', {name: 'Rename'}).click();
  await box.fill('Nothing');
  await box.press('Escape');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('My chain');
});

test('when the engine fails, the last number stays, dimmed, with a way back', async ({page}) => {
  // A request that the engine cannot read stands in for a build that it cannot work out.
  await page.addInitScript(() => {
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest: []) {
      send.call(this, message.body?.includes('"Ripping Flesh":4') ? {...message, body: '{'} : message, ...rest);
    };
  });
  await open(page, 'skills');
  await expect(dps(page)).toHaveText('764');
  await main(page).getByRole('button', {name: 'Ripping Flesh rank 4'}).click();
  await expect(results(page).getByRole('alert')).not.toBeEmpty();
  await expect(dps(page)).toHaveText('764');
  await expect(dps(page)).toHaveCSS('opacity', '0.45');
  await results(page).getByRole('button', {name: 'Undo the last change'}).click();
  await expect(results(page).getByRole('alert')).toHaveCount(0);
  await expect(dps(page)).toHaveCSS('opacity', '1');
});

test('when the engine does not load, the page says so and can try again', async ({page}) => {
  await open(page, 'class');
  let broken = true;
  await page.route('**/engine.wasm', route => broken ? route.abort() : route.fallback());
  await page.reload();
  const alert = main(page).getByRole('alert');
  await expect(alert).toContainText('could not be loaded');
  broken = false;
  await alert.getByRole('button', {name: 'Try again'}).click();
  await expect(dps(page)).toHaveText('764');
});

for (const width of [320, 390, 1000, 1240, 1440]) test(`nothing scrolls sideways in the Builder at ${width}`, async ({page}) => {
  await page.setViewportSize({width, height: 844});
  for (const step of ['class', 'skills']) {
    await open(page, step, 14);
    await expect(dps(page)).toHaveText('781');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width > 999) continue;
    const small = await page.locator('main :is(button, input, a, [role=radio]):visible').evaluateAll(all => all.filter(e => !e.hasAttribute('data-inline') && e.getBoundingClientRect().height < 39.5).map(e => e.outerHTML.slice(0, 90)));
    expect(small).toEqual([]);
  }
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('the tab bar has the colour of the class, and the step list opens any step', async ({page}) => {
    await open(page, 'skills');
    const tab = page.getByRole('navigation', {name: 'Main, on phones'}).getByRole('link', {name: 'Builder'});
    await expect(tab).toHaveCSS('color', 'rgb(241, 108, 131)');
    await expect(main(page)).toContainText('Step 2 of 6');
    await expect(page.getByRole('banner')).toBeHidden();
    await main(page).getByRole('button', {name: /Skills\s*Step 2 of 6/}).click();
    await page.getByRole('dialog', {name: 'Steps'}).getByRole('link', {name: /Passives/}).click();
    await expect(page).toHaveURL('/build/passives');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await main(page).getByRole('link', {name: 'Next'}).click();
    await expect(page).toHaveURL('/build/review');
    await expect(main(page).getByRole('link', {name: 'Next'})).toHaveCount(0);
  });
  test('the results open above the bar', async ({page}) => {
    await open(page, 'class');
    await results(page).getByRole('button', {name: 'Results'}).click();
    await expect(results(page)).toContainText('health');
    await results(page).getByRole('button', {name: 'Hide'}).click();
    await expect(results(page).getByRole('button', {name: 'Results'})).toBeVisible();
  });
});

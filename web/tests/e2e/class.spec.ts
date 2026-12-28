import {expect, test, type Page} from '@playwright/test';
import {dps, main} from './open';

const panel = (page: Page, name: string) => main(page).getByRole('region', {name, exact: true});
const mode = (page: Page, name: 'Simple' | 'Advanced') => main(page).getByRole('radio', {name});
const skill = (page: Page, name: string) => panel(page, 'Skills').getByRole('group', {name: 'Skills'}).getByRole('button', {name: new RegExp(`^${name}`)});
const chosen = (page: Page) => panel(page, 'Skills').getByRole('article');
const advanced = (page: Page) => page.addInitScript(() => { if (!localStorage.getItem('sb:advanced')) localStorage.setItem('sb:advanced', '1'); });
const top = async (page: Page, name: string) => (await panel(page, name).boundingBox())!.y;

test('a class page says how the class plays and how good it is, without starting the engine', async ({page}) => {
  const asked: string[] = [];
  page.on('request', request => asked.push(request.url()));
  await page.goto('/classes/bloodripper');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Bloodripper');
  await expect(page).toHaveTitle('Bloodripper · Superior Builds');
  await expect(main(page)).toContainText('Executioner, War Sickle');
  await expect(main(page)).toContainText('A war-sickle butcher who opens wounds, marks victims and executes them in chains.');
  await expect(panel(page, 'How it plays')).toContainText(/^How it plays\s*Crimson Covenant doubles .* chains it\.\s*Good at.*Kills any non-boss outright through Reap.*Watch out for.*Bosses can't be executed$/);
  const good = panel(page, 'How good is it');
  await expect(good).toContainText('779 DPS on its own');
  await expect(good).toContainText('2nd of 24 classes. 4 of its 14 skills change this number. Summons, healing and many other effects aren’t counted.');
  await expect(good).toContainText(/Best at damage\s*Little or no mobility(?! and)/);
  for (const [name, word] of [['Damage', 'Excellent, 5 of 5'], ['Toughness', 'Fair, 2.5 of 5'], ['Healing', 'Weak, 2 of 5'], ['Mobility', 'None found, 0 of 5'], ['Control', 'Weak, 1.5 of 5']]) {
    await expect(good.getByRole('meter', {name})).toHaveAttribute('aria-valuetext', word!);
  }
  await expect(good).toContainText(/Range\s*Melee\s*Fights with a War Sickle/);
  await expect(good.getByRole('meter'), 'the range is a word').toHaveCount(5);
  await expect(panel(page, 'Weapon mastery').getByRole('listitem').first()).toHaveText(/Sweeping Harvest\s*Harvest reaches 25% farther\.\s*Quick Sweep\s*Harvest completes its sweep 25% sooner\./);
  await expect(panel(page, 'Playstyle')).toContainText('Melee, Affliction, Companion, Magic');
  expect(asked.filter(url => url.includes('engine.wasm'))).toEqual([]);
});

test('Ripping Flesh goes from 5% to 25% in Simple, and has five columns in Advanced', async ({page}) => {
  await page.goto('/classes/bloodripper');
  await expect(chosen(page)).toContainText('Passive. First in the path.');
  await expect(chosen(page)).toContainText('+379 DPS');
  await expect(chosen(page)).toContainText(/Laceration: Trigger chance\s*5% → 25%/);
  await expect(chosen(page)).toContainText(/Rank 3\s*Deep Cuts\s*Critical hits have a separate 25% chance/);
  await expect(chosen(page)).not.toContainText('Rank 4: Laceration');
  await expect(chosen(page).getByRole('table')).toHaveCount(0);
  await expect(panel(page, 'All skills in numbers')).toHaveCount(0);
  await mode(page, 'Advanced').click();
  const table = chosen(page).getByRole('table');
  await expect(table.getByRole('columnheader')).toHaveText(['Rank', '1', '2', '3', '4', '5']);
  await expect(table.getByRole('row').nth(1)).toHaveText(/^Laceration: Trigger chance\s*5%\s*10%\s*15%\s*20%\s*25%$/);
  await expect(table.getByRole('row').last()).toHaveText(/^DPS added in its ready build\s*(\+379\s*){5}$/);
  await expect(chosen(page)).toContainText('Rank 4: Laceration chance on critical hits 50%. Rank 5: Laceration chance on critical hits 75%.');
});

test('a skill opens in the box and stays in the address', async ({page}) => {
  await page.goto('/classes/bloodripper');
  await expect(skill(page, 'Ripping Flesh')).toHaveAttribute('aria-pressed', 'true');
  await skill(page, 'Reap').click();
  await expect(chosen(page).getByRole('heading', {name: 'Reap'})).toBeVisible();
  await expect(chosen(page)).toContainText('Needs Marked For Death.');
  await expect(chosen(page)).toContainText(/No DPS counted\s*It helps in ways the DPS number leaves out/);
  await expect(page).toHaveURL('/classes/bloodripper?skill=Reap');
  await page.reload();
  await expect(skill(page, 'Reap')).toHaveAttribute('aria-pressed', 'true');
});

test('a skill with choices says when and what to pick, and what each choice does', async ({page}) => {
  await page.goto('/classes/stormborn?skill=Maelstrom');
  await expect(chosen(page)).toContainText('At rank 1, pick Frost or Lightning.');
  await expect(chosen(page)).toContainText('Frost: Physical projectile hits have a 3%/6%/9%/12%/15% chance to apply Frozen for 10s.');
  await expect(chosen(page)).toContainText(/Frost: Frozen Trigger chance\s*3% → 15%/);
});

test('ranks that add something new are listed, and a value that starts later has a dash', async ({page}) => {
  await page.goto('/classes/plague_doctor?skill=Pestilence');
  await expect(chosen(page)).toContainText(/Added to the Rat Upgrade pool\s*Remedy, Bee, Support, Ender, Armor/);
  await mode(page, 'Advanced').click();
  await expect(chosen(page)).toContainText('Added to the Rat Upgrade pool. Rank 2: Remedy, Bee, Support. Rank 3: Ender, Armor, Strength, Poison. Rank 4:');
  await expect(chosen(page).getByRole('columnheader'), 'no columns without numbers').toHaveCount(0);
  await page.goto('/classes/stormborn?skill=Tempest');
  await expect(chosen(page).getByRole('row').filter({hasText: 'Chilled Duration'})).toHaveText(/–\s*6s\s*9s\s*12s\s*15s$/);
  await page.goto('/classes/shinobi?skill=Spiritbound+Leap');
  await expect(chosen(page).getByRole('row').filter({hasText: 'Forward launch speed'})).toHaveText(/1\.2\s*1\.3\s*1\.4\s*1\.5\s*1\.6$/);
});

test('a skill that costs damage at a low rank shows it as a loss', async ({page}) => {
  await advanced(page);
  await page.goto('/classes/battlemage?skill=Battlefever');
  await expect(chosen(page).getByRole('row').last()).toHaveText(/±0\s*-9\s*\+22\s*\+49\s*\+40$/);
});

test('a skill that only costs damage says at which ranks', async ({page}) => {
  await page.goto('/classes/guardian?skill=Seraphim');
  await expect(chosen(page)).toContainText(/[−-]14 DPS\s*at ranks 1 to 4, no change at rank 5/);
});

test('Advanced lists every skill in numbers, below what Simple shows', async ({page}) => {
  await page.goto('/classes/bloodripper');
  await mode(page, 'Advanced').click();
  const all = panel(page, 'All skills in numbers').getByRole('button');
  await expect(all).toHaveCount(14);
  await expect(all.first()).toHaveText(/^Ripping Flesh\s*Passive\s*Laceration: Trigger chance 5%\s→\s25%\s*Laceration: Duration 2s\s→\s6s\s*\+379/);
  await expect(all.nth(3)).toHaveText(/^Blood Pact\s*Companion.*–/);
  expect(await top(page, 'All skills in numbers')).toBeGreaterThan(await top(page, 'Weapon mastery'));
  await expect(panel(page, 'How good is it')).toContainText('2.5 of 5, average 3.3');
  await expect(panel(page, 'How good is it')).toContainText('The line on each bar is the average of all 24 classes.');
  await all.filter({hasText: 'Blood Fever'}).click();
  await expect(chosen(page).getByRole('heading', {name: 'Blood Fever'}), 'the box comes into view').toBeInViewport();
  await expect(all.filter({hasText: 'Blood Fever'})).toHaveAttribute('aria-pressed', 'true');
});

test('Advanced does not move the panels above the ones that grow', async ({page}) => {
  await page.goto('/classes/bloodripper');
  const at = async () => [await top(page, 'How it plays'), await top(page, 'Skills'), await top(page, 'How good is it'), (await chosen(page).boundingBox())!.y];
  await expect(chosen(page)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const simple = await at();
  await mode(page, 'Advanced').click();
  await expect(panel(page, 'All skills in numbers')).toBeVisible();
  expect(await at()).toEqual(simple);
});

test('the choice of Advanced holds between a class page and the Builder', async ({page}) => {
  await page.goto('/classes/bloodripper');
  await mode(page, 'Advanced').click();
  await main(page).getByRole('button', {name: 'Start as Bloodripper'}).click();
  await expect(page).toHaveURL('/build/class');
  await expect(page.getByRole('radio', {name: 'Advanced'})).toHaveAttribute('aria-checked', 'true');
  await expect(dps(page)).toHaveText(/[1-9]/);
  await page.getByRole('radio', {name: 'Simple'}).click();
  await page.goto('/classes/vampire');
  await expect(mode(page, 'Simple')).toHaveAttribute('aria-checked', 'true');
});

test('the class leads to its build, to all of its builds and to classes that go well with it', async ({page}) => {
  await page.goto('/classes/bloodripper');
  await expect(main(page).getByRole('link', {name: 'See its build'})).toHaveAttribute('href', '/builds/bleed-and-execute');
  await expect(panel(page, 'Ready build').getByRole('link').first()).toHaveText(/^Bleed and execute\s*781\s*DPS\s*Bloodripper and 3 more, 349 class points$/);
  await expect(panel(page, 'Ready build').getByRole('link').first()).toHaveAttribute('href', '/builds/bleed-and-execute');
  await expect(panel(page, 'Ready build').getByRole('link', {name: 'See all builds'})).toHaveAttribute('href', '/builds?class=bloodripper');
  const pairs = panel(page, 'Pairs well with').getByRole('link');
  await expect(pairs).toHaveText([/^Vampire\s*Vampire's claws/, /^Plague Doctor/, /^Conjurer/]);
  await pairs.first().click();
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Vampire');
  await expect(skill(page, 'Blood'), 'its own first skill is open').not.toHaveCount(0);
  await expect(panel(page, 'Skills').getByRole('group', {name: 'Skills'}).locator('[aria-pressed=true]')).toHaveCount(1);
  await main(page).getByRole('link', {name: 'All classes'}).click();
  await expect(page).toHaveURL('/classes');
});

test('below the pictures the page says how to play the class, and what to wear with it', async ({page}) => {
  await page.goto('/classes/bloodripper');
  const steps = panel(page, 'Step by step');
  await expect(steps).toContainText('Shred with basic hits to stack Laceration, then Bleeding on top.', {useInnerText: true});
  await expect(steps).toContainText('Harvest spreads Bleeding to six more enemies.', {useInnerText: true});
  const first = panel(page, 'Skills to take first');
  await first.getByRole('button', {name: 'Marked For Death'}).first().click();
  await expect(chosen(page).getByRole('heading', {name: 'Marked For Death'})).toBeInViewport();
  await expect(first).toContainText('All of these at rank 1 cost 14 points, and at rank 5 102 points.');
  const weapon = panel(page, 'War Sickle');
  await expect(weapon).toContainText('Craft the War Sickle at the Modular Workbench.');
  await expect(weapon).toContainText('Press Weapon Ability while grounded to lunge and sweep through enemies.', {useInnerText: true});
  await expect(weapon.getByRole('row').last()).toHaveText(/^Charged Auric\s*16\.8$/);
  await expect(weapon.getByRole('link', {name: /Devastator/})).toHaveAttribute('href', /^\/database\/items\?item=hazennstuff/);
  await expect(panel(page, 'Armor').getByRole('listitem')).toHaveCount(8);
  await expect(panel(page, 'Adding more classes').getByRole('listitem')).toHaveText([/^Berserker\s*Power 1, 5 points\s*Ragnarök adds/, /^Kensei\s*Power 3, 10 points/, /^Vampire\s*Power 5, 10 points/], {useInnerText: true});
  const wants = panel(page, 'What it creates and what it wants');
  await expect(wants).toContainText(/Creates\s*Bleeding\s*Ripping Flesh, To the Bone, Blood Pact, Spray Of Blood/);
  await expect(wants.getByRole('link', {name: 'See which classes link up with these'})).toHaveAttribute('href', '/guides/combos?a=bloodripper');
  await expect(panel(page, 'With two classes: Execution chain')).toContainText('At 10 stacks that is 40%.');
  await expect(panel(page, 'Pick it if')).toContainText('you want brutal pack clearing and execution moments.');
});

test('a class for which the guides have less leaves those parts out', async ({page}) => {
  await page.goto('/classes/mercenary');
  await expect(panel(page, 'Skills to take first')).toBeVisible();
  await expect(main(page).getByRole('table')).toHaveCount(0);
  await page.goto('/classes/berserker');
  await expect(main(page)).toContainText('The pack files name no special technique for this weapon.');
  await page.goto('/classes/juggernaut');
  await expect(panel(page, 'Adding more classes')).toContainText('If you have access');
  await page.goto('/classes/guardian');
  await expect(panel(page, 'Adding more classes')).not.toContainText('If you have access');
  await expect(main(page)).not.toContainText(/Paladin(?! )/);
});

test('terms in the texts of a class explain themselves', async ({page}) => {
  await page.goto('/classes/bloodripper');
  const term = chosen(page).getByRole('button', {name: 'Laceration', exact: true});
  await expect(term).toHaveCount(1);
  await term.focus();
  await expect(page.getByRole('tooltip').filter({visible: true})).toHaveCount(1);
});

test('a class whose skills change no DPS says to read the number as the weapon alone', async ({page}) => {
  await page.goto('/classes/shaman');
  await expect(panel(page, 'How good is it')).toContainText('None of its 14 skills change this number, so read it as the weapon alone. Summons and many other effects aren’t counted.');
  await expect(panel(page, 'Skills'), 'its skills are no single path').toContainText('Most skills need another one first');
  await page.goto('/classes/mercenary');
  await expect(panel(page, 'How good is it')).toContainText('1 of its 12 skills changes this number.');
});

test('a class for supporters says so', async ({page}) => {
  await page.goto('/classes/soulbinder');
  await expect(main(page).getByText('Supporters only', {exact: true})).toBeVisible();
});

for (const id of ['paladin', 'zzz']) test(`/classes/${id} is not a class of this site`, async ({page}) => {
  await page.goto(`/classes/${id}`);
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Class not found');
  await main(page).getByRole('link', {name: 'See all classes'}).click();
  await expect(page).toHaveURL('/classes');
});

test('an unknown skill in the address opens the first one', async ({page}) => {
  await page.goto('/classes/bloodripper?skill=Nothing');
  await expect(skill(page, 'Ripping Flesh')).toHaveAttribute('aria-pressed', 'true');
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});

  test('how good the class is comes first, and the numbers of all skills last', async ({page}) => {
    await advanced(page);
    await page.goto('/classes/bloodripper');
    await expect(panel(page, 'Skills')).toBeVisible();
    await expect(main(page).getByRole('heading', {level: 2})).toHaveText(['How good is it', 'How it plays', 'Skills', 'Pairs well with', 'Weapon mastery', 'Ready build', 'Playstyle', 'Pick it if', 'Step by step', 'Skills to take first', 'War Sickle', 'Armor', 'Adding more classes', 'What it creates and what it wants', 'With two classes: Execution chain', 'All skills in numbers']);
    const row = chosen(page).getByRole('row').nth(1);
    await expect(row).toHaveText(/^Laceration: Trigger chance\s*5%\s*10%\s*15%\s*20%\s*25%$/);
  });
});

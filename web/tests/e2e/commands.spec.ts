import {expect, test, type Page} from '@playwright/test';
import {main, open} from './open';

const copied = (page: Page) => page.evaluate(async () => (await navigator.clipboard.readText()).replaceAll('\r\n', '\n'));
const group = (page: Page, name: string) => main(page).getByRole('region', {name, exact: true});
const rows = (page: Page) => main(page).getByRole('button', {name: /^Copy \//});
const sections = (page: Page) => main(page).getByRole('group', {name: 'Section'});
const search = (page: Page) => main(page).getByRole('searchbox', {name: 'Search commands'});
test.use({permissions: ['clipboard-read', 'clipboard-write']});

test('all commands stand in ten groups, and Copy copies one', async ({page}) => {
  await page.goto('/commands');
  await expect(main(page).getByRole('radio', {name: 'All commands'})).toHaveAttribute('aria-checked', 'true');
  await expect(sections(page).getByRole('button')).toHaveText([/^All\s*68$/, /^Do this first\s*7$/, /^Skills and classes\s*9$/, /^Weapons, armor and gems\s*13$/, /^Spells and mana\s*7$/, /^Between attempts\s*7$/, /^Measure damage\s*6$/, /^Bosses and difficulty\s*8$/, /^Save a build and swap back\s*3$/, /^Getting around\s*6$/, /^Read and change your stats\s*2$/, /^Commands to avoid\s*2$/]);
  await expect(rows(page)).toHaveCount(68);
  await expect(main(page)).toContainText('have not been run in the game');
  await rows(page).first().click();
  expect(await copied(page)).toBe('/gamerule keepInventory true');
  await expect(group(page, 'Do this first').getByRole('button').first()).toHaveText(/^Copied/);
  await expect(main(page).getByRole('status').filter({hasText: 'is copied'})).toHaveText('/gamerule keepInventory true is copied.');
  await rows(page).first().click();
  await expect(main(page).getByRole('button', {name: /^Copied/}), 'only the last one says so').toHaveCount(1);
});

test('the search takes a command from the address, writes it back and finds rows of the tables', async ({page}) => {
  await page.goto('/commands?q=%2Fgamerule+keepInventory+true');
  await expect(search(page)).toHaveValue('/gamerule keepInventory true');
  await expect(rows(page)).toHaveCount(1);
  await search(page).fill('rat_baron');
  await expect(page).toHaveURL('/commands?q=rat_baron');
  await expect(group(page, 'Bosses and difficulty').getByRole('table')).toBeVisible();
  await expect(group(page, 'Bosses and difficulty').getByRole('row')).toHaveCount(2);
  await search(page).fill('zzzz');
  await expect(main(page)).toContainText('No command fits that.');
  await main(page).getByRole('button', {name: 'Clear the search'}).click();
  await expect(rows(page)).toHaveCount(68);
});

test('a section shows only its group, and stays in the address', async ({page}) => {
  await page.goto('/commands');
  await sections(page).getByRole('button', {name: /^Getting around/}).click();
  await expect(page).toHaveURL('/commands?group=getting-around');
  await expect(rows(page)).toHaveCount(6);
  await page.reload();
  await expect(main(page).getByRole('region')).toHaveCount(1);
  await expect(sections(page).locator('[aria-pressed=true]')).toHaveText(/^Getting around/);
});

test('commands to avoid come last, with a warning and without Copy', async ({page}) => {
  await page.goto('/commands');
  const avoid = main(page).getByRole('region').last();
  await expect(avoid).toHaveAccessibleName('Commands to avoid');
  await expect(avoid.getByRole('listitem')).toHaveCount(2);
  await expect(avoid).toContainText('/kubejs custom_command health sets your maximum health to 1,000.');
  await expect(avoid.getByRole('button')).toHaveCount(0);
  await expect(group(page, 'Skills and classes').getByText('Careful:'), 'commands that clear something say so').toHaveCount(2);
});

test('the lists of IDs, the steps and the notes of a group are there', async ({page}) => {
  await page.goto('/commands');
  const save = group(page, 'Save a build and swap back');
  await expect(save.getByRole('listitem').first()).toContainText('Press the Characters key');
  await expect(save).toContainText('You cannot switch within 10 seconds of dealing or taking damage');
  const table = group(page, 'Skills and classes');
  await expect(table.getByRole('table')).toBeHidden();
  await table.getByText('Skill IDs for each class').click();
  await expect(table.getByRole('row')).toHaveCount(21);
});

test('"From a build" writes the commands for a ready build', async ({page}) => {
  await page.goto('/commands');
  await main(page).getByRole('radio', {name: 'From a build'}).click();
  await expect(page).toHaveURL('/commands?build=execution-chain');
  await expect(sections(page).getByRole('button')).toHaveText([/^All\s*93$/, /^Get the points\s*3$/, /^Bloodripper skills\s*39$/, /^Berserker skills\s*23$/, /^Gear\s*17$/, /^Gems\s*6$/, /^Spells\s*5$/]);
  const skills = group(page, 'Bloodripper skills');
  await expect(skills.getByRole('button', {name: /^Copy \//}), 'long groups start short').toHaveCount(6);
  await skills.getByRole('button', {name: 'Show all 39'}).click();
  await expect(skills.getByRole('button', {name: /^Copy \//})).toHaveCount(39);
  await main(page).getByRole('button', {name: 'Copy all 93'}).click();
  const lines = (await copied(page)).split('\n');
  expect(lines).toHaveLength(93);
  expect(lines[0]).toBe('superior_skills pst points add @s superior_skills:generic 500');
  await expect(main(page).getByRole('button', {name: 'Copied', exact: true})).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--c').toLowerCase())).toBe('#f16c83');
});

test('another build can be chosen, and a class without IDs says why it has no commands', async ({page}) => {
  await page.goto('/commands?build=execution-chain&group=gems');
  await main(page).getByRole('combobox', {name: 'Build'}).selectOption({label: 'Proc storm'});
  await expect(page).toHaveURL('/commands?build=proc-storm');
  await expect(group(page, 'Runeweaver skills')).toBeVisible();
  await page.goto('/classes/reaper');
  await main(page).getByRole('link', {name: 'See its build'}).click();
  await main(page).getByRole('link', {name: 'Get the commands to test it'}).click();
  await expect(main(page)).toContainText(/No commands for Reaper.*: the pack marks (it|them) as preview, so the skill IDs are not listed\./);
  await expect(group(page, 'Reaper skills')).toHaveCount(0);
});

test('the open build comes first', async ({page}) => {
  await open(page, 'gear', {n: 0, change: 'b.name = "Mine"; b.spells = b.spells.slice(0, 1)'});
  await expect(page.getByTestId('dps')).toHaveText(/\d/);
  await page.getByRole('banner').getByRole('link', {name: 'Commands'}).click();
  await main(page).getByRole('radio', {name: 'From a build'}).click();
  await expect(page).toHaveURL('/commands?build=mine');
  await expect(main(page).getByRole('combobox', {name: 'Build'}).locator('option').first()).toHaveText('Mine (your open build)');
  await expect(sections(page).getByRole('button', {name: /^Spells/})).toHaveText(/1$/);
});

test('an address with a build that does not exist says so', async ({page}) => {
  await page.goto('/commands?build=nothing');
  await expect(main(page)).toContainText('There is no build at this address.');
  await expect(main(page).getByRole('combobox', {name: 'Build'})).toBeVisible();
});

test('with guide builds hidden, none can be chosen or opened', async ({page}) => {
  await page.route('**/settings.json', route => route.fulfill({json: {hideGuideBuilds: true, hideGuidePages: true}}));
  await page.goto('/commands?build=greater-lightning-beam-crafted');
  await expect(main(page)).toContainText('There is no build at this address.');
  await expect(main(page).getByRole('option', {name: /Lightning Beam/})).toHaveCount(0);
});

test('without a clipboard the command can be copied by hand', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {value: {writeText: () => Promise.reject(Error('denied'))}}));
  await page.goto('/commands');
  await rows(page).first().click();
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue('/gamerule keepInventory true');
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('groups start with six commands, and the sections scroll', async ({page}) => {
    await page.goto('/commands');
    await expect(group(page, 'Do this first').getByRole('button', {name: /^Copy \//})).toHaveCount(6);
    await group(page, 'Do this first').getByRole('button', {name: 'Show all 7'}).click();
    await expect(group(page, 'Do this first').getByRole('button', {name: /^Copy \//})).toHaveCount(7);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });
});

import {expect, test, type Page} from '@playwright/test';

const header = (page: Page) => page.getByRole('banner').getByRole('combobox', {name: 'Search the site'});
const quick = (page: Page) => page.getByRole('dialog', {name: 'Quick search'});
/** The keys work once the page is drawn. */
const ready = async (page: Page) => {
  await page.goto('/glossary');
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
};
const settings = (page: Page, body: object) => page.route('**/settings.json', route => route.fulfill({json: body}));

test('typing in the header shows five matches, and Enter opens the results', async ({page}) => {
  await page.goto('/glossary');
  await header(page).fill('reap');
  const hits = page.getByRole('listbox').getByRole('option');
  await expect(hits).toHaveCount(5);
  await expect(hits.first()).toContainText('ReapBloodripper skill');
  await expect(page.getByRole('link', {name: /^See all \d+ results$/})).toBeVisible();
  await header(page).press('Enter');
  await expect(page).toHaveURL('/search?q=reap');
  await expect(page.getByRole('main').getByRole('searchbox')).toHaveValue('reap');
  await expect(page.getByRole('banner').getByRole('combobox')).toHaveCount(0);
});

test('in the header, arrows pick a match and Escape closes the list', async ({page}) => {
  await page.goto('/glossary');
  await header(page).fill('reap');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', {selected: true})).toContainText('Reaper');
  expect(await header(page).getAttribute('aria-activedescendant')).toBe(await page.getByRole('option', {selected: true}).getAttribute('id'));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(header(page)).toHaveValue('reap');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/skills\?item=bloodripper%7CReap$/);
  await expect(page.getByRole('listbox')).toBeHidden();
  await expect(header(page)).toHaveValue('');
});

test('a click on a match opens it, and a click elsewhere closes the list', async ({page}) => {
  await page.goto('/glossary');
  await header(page).fill('bloodripper');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.mouse.click(5, 500);
  await expect(page.getByRole('listbox')).toBeHidden();
  await header(page).click();
  await page.getByRole('option').first().click();
  await expect(page).toHaveURL('/classes/bloodripper');
});

for (const key of ['Control+k', 'Meta+k']) {
  test(`${key} opens the window, arrows and Enter open a result`, async ({page}) => {
    await ready(page);
    await page.keyboard.press(key);
    const input = quick(page).getByRole('combobox');
    await expect(input).toBeFocused();
    await page.keyboard.type('reap');
    const picked = quick(page).getByRole('option', {selected: true});
    await expect(quick(page).getByRole('option')).toHaveCount(7);
    await expect(picked).toContainText('Bloodripper skill');
    await page.keyboard.press('ArrowUp');
    await expect(quick(page).getByRole('option').last()).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(picked).toContainText('Reaper');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/classes/reaper');
    await expect(quick(page)).toBeHidden();
  });
}

test('Escape closes the window and gives the focus back', async ({page}) => {
  await page.goto('/glossary');
  const opener = page.getByRole('button', {name: 'Open quick search'});
  await opener.click();
  await page.keyboard.type('blood');
  await expect(quick(page).getByRole('option').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(quick(page)).toBeHidden();
  await expect(opener).toBeFocused();
  await page.keyboard.press('Control+k');
  await quick(page).getByRole('button', {name: 'Close'}).click();
  await expect(quick(page)).toBeHidden();
});

test('a mouse that only lies there does not change what Enter opens', async ({page}) => {
  await ready(page);
  await page.mouse.move(720, 330);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('reap');
  const hits = quick(page).getByRole('option');
  await expect(hits).toHaveCount(7);
  await expect(hits.first()).toHaveAttribute('aria-selected', 'true');
  await hits.nth(4).hover();
  await expect(hits.nth(4)).toHaveAttribute('aria-selected', 'true');
});

test('the window says when nothing matches, and leads to all results', async ({page}) => {
  await ready(page);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('xyzzy');
  await expect(quick(page)).toContainText('Nothing matches. Check the spelling, or try part of the name.');
  await quick(page).getByRole('combobox').fill('blood');
  await quick(page).getByRole('link', {name: /^See all \d+ results$/}).click();
  await expect(page).toHaveURL('/search?q=blood');
  await expect(quick(page)).toBeHidden();
});

test('results stand in groups with counts, and one group can be shown whole', async ({page}) => {
  await page.goto('/search?q=blood');
  const main = page.getByRole('main'), spells = main.getByRole('region', {name: 'Spells'});
  await expect(main.getByRole('status')).toHaveText(/^\d+ results for “blood”$/);
  await expect(spells.getByRole('listitem').filter({visible: true})).toHaveCount(4);
  await spells.getByRole('link', {name: 'See all 65'}).click();
  await expect(page).toHaveURL('/search?q=blood&show=spells');
  await expect(main.getByRole('region')).toHaveCount(1);
  await expect(main.getByRole('button', {name: 'Spells 65'})).toHaveAttribute('aria-pressed', 'true');
  await expect(spells.getByRole('listitem')).toHaveCount(24);
  await main.getByRole('button', {name: 'Show 24 more'}).click();
  await main.getByRole('button', {name: 'Show 17 more'}).click();
  await expect(spells.getByRole('listitem')).toHaveCount(65);
  await expect(main.getByRole('button', {name: /^Show/})).toHaveCount(0);
  await page.goBack();
  await expect(main.getByRole('region', {name: 'Items'})).toBeVisible();
});

test('the address follows the typing without filling the history', async ({page}) => {
  await page.goto('/glossary');
  await page.goto('/search?q=blood');
  const main = page.getByRole('main'), box = main.getByRole('searchbox');
  await box.press('End');
  await box.pressSequentially('rip', {delay: 20});
  await expect(box).toHaveValue('bloodrip');
  await expect(page).toHaveURL('/search?q=bloodrip');
  await expect(main.getByRole('status')).toContainText('“bloodrip”');
  await main.getByRole('button', {name: 'Clear'}).click();
  await expect(box).toBeFocused();
  await expect(page).toHaveURL('/search');
  await expect(main.getByRole('status')).toHaveText(/^Search 1,960 items, 847 spells, 677 passives and more$/);
  await main.getByRole('button', {name: 'Enigma'}).click();
  await expect(box).toHaveValue('Enigma');
  await expect(main.getByRole('region', {name: 'Items'})).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/glossary');
});

test('a result that is left right after typing does not pull the page back', async ({page}) => {
  await page.goto('/search?q=blood');
  await page.getByRole('main').getByRole('searchbox').fill('bloodripper');
  await page.getByRole('link', {name: /^Bloodripper/}).first().click();
  await page.waitForTimeout(500);
  await expect(page).toHaveURL('/classes/bloodripper');
});

test('nothing found says so and offers ideas', async ({page}) => {
  await page.goto('/search?q=xyzzy');
  const main = page.getByRole('main');
  await expect(main.getByRole('status')).toHaveText('Nothing matches “xyzzy”');
  await expect(main.getByRole('heading', {name: 'Try one of these'})).toBeVisible();
});

test('hidden guide pages and builds are not found', async ({page}) => {
  await settings(page, {hideGuideBuilds: true, hideGuidePages: true});
  await page.goto('/search?q=max+damage');
  const main = page.getByRole('main');
  await expect(main.getByRole('status')).toContainText('“max damage”');
  await expect(main.getByRole('region', {name: 'Guides'})).toHaveCount(0);
});

test('a list that cannot be loaded is explained, and works again after a new try', async ({page}) => {
  let broken = true;
  await page.route('**/data/search.json', route => broken ? route.abort() : route.fallback());
  await page.goto('/search?q=blood');
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText('could not be loaded');
  broken = false;
  await alert.getByRole('button', {name: 'Try again'}).click();
  await expect(page.getByRole('region', {name: 'Spells'})).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('the search button opens an empty search, three results show per group', async ({page}) => {
    await page.goto('/');
    await page.getByRole('link', {name: 'Search'}).click();
    const box = page.getByRole('main').getByRole('searchbox');
    await expect(box).toBeFocused();
    await box.fill('blood');
    await expect(page.getByRole('region', {name: 'Spells'}).getByRole('listitem').filter({visible: true})).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});

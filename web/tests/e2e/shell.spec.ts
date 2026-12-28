import {expect, test} from '@playwright/test';

const PAGES: [address: string, title: string][] = [
  ['/', 'Make your Superior RPG build'],
  ['/search?q=reap', 'Search'],
  ['/build/start', 'How do you want to start?'],
  ['/build/start/class', 'Pick a class'],
  ['/build/start/playstyle', 'Pick a playstyle'],
  ['/build/start/weapon', 'Pick a weapon'],
  ['/build/start/import', 'Import a build'],
  ['/build/start/blank', 'Start a blank build'],
  ['/builds', 'Builds'],
  ['/builds/execution-chain', 'Execution chain'],
  ['/shared', 'Shared build'],
  ['/classes', 'Classes'],
  ['/classes/bloodripper', 'Bloodripper'],
  ['/database', 'Database'],
  ['/database/items', 'Items'],
  ['/commands', 'Commands'],
  ['/guides/gear', 'Gear'],
  ['/glossary', 'Glossary'],
  ['/my-builds', 'Your builds'],
  ['/compare', 'Compare two builds'],
];

for (const [address, title] of PAGES) {
  test(`${address} shows its title`, async ({page}) => {
    await page.goto(address);
    await expect(page.getByRole('heading', {level: 1})).toHaveText(title);
  });
}

for (const step of ['gear', 'gear/browse?slot=weapon']) test(`/build/${step} leads to the start page without an open build`, async ({page}) => {
  await page.goto(`/build/${step}`);
  await expect(page).toHaveURL('/build/start');
});

test('/builder leads to the start page', async ({page}) => {
  await page.goto('/builder');
  await expect(page).toHaveURL('/build/start');
});

test('an unknown address says so and offers a search', async ({page}) => {
  await page.goto('/no/such/page');
  await expect(page.getByRole('heading', {level: 1})).toHaveText('Page not found');
  const search = page.getByRole('main').getByRole('combobox');
  await search.fill('reap & sow');
  await search.press('Enter');
  await expect(page).toHaveURL('/search?q=reap+%26+sow');
});

for (const [address, link] of [['/classes', 'Classes'], ['/classes/bloodripper', 'Classes'], ['/build/start', 'Builder'], ['/builds', 'Builds'], ['/commands', 'Commands']]) {
  test(`the header marks ${link} on ${address}`, async ({page}) => {
    await page.goto(address);
    await expect(page.getByRole('banner').locator('[aria-current=page]')).toHaveText([link]);
  });
}

test('the theme follows the device until the button is used, then stays', async ({page}) => {
  const html = page.locator('html');
  await page.goto('/');
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({colorScheme: 'light'});
  await expect(html).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', {name: 'Switch to dark'}).click();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(html).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', {name: 'Switch to light'})).toBeVisible();
});

test('the theme is set before the app runs', async ({page}) => {
  await page.route('**/src/main.tsx', route => route.abort());
  await page.emulateMedia({colorScheme: 'light'});
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('the site font is used, wide', async ({page}) => {
  await page.goto('/');
  const h1 = page.getByRole('heading', {level: 1});
  await expect(h1).toHaveCSS('font-stretch', '122%');
  expect(await page.evaluate(async () => (await document.fonts.load("800 56px 'Archivo Variable'")).length)).toBeGreaterThan(0);
});

test.describe('on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});

  test('the tab bar marks the current page', async ({page}) => {
    await page.goto('/database/items');
    await expect(page.locator('[aria-current=page]:visible')).toHaveText(['Database']);
  });

  test('More opens the other pages and closes after a choice', async ({page}) => {
    await page.goto('/');
    await expect(page.getByRole('link', {name: 'Glossary'})).toBeHidden();
    await page.getByRole('button', {name: 'More'}).click();
    await page.getByRole('link', {name: 'Glossary'}).click();
    await expect(page.getByRole('heading', {level: 1})).toHaveText('Glossary');
    await expect(page.getByRole('link', {name: 'Glossary'})).toBeHidden();
  });

  test('More closes on Escape and gives focus back', async ({page}) => {
    await page.goto('/');
    const more = page.getByRole('button', {name: 'More'});
    await more.click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('link', {name: 'Glossary'})).toBeHidden();
    await expect(more).toBeFocused();
  });
});

for (const width of [320, 390, 1000, 1440]) {
  test(`nothing scrolls sideways at ${width}`, async ({page}) => {
    await page.setViewportSize({width, height: 800});
    for (const address of ['/', '/build/start', '/build/start/class', '/build/start/playstyle', '/build/start/weapon', '/build/start/import', '/no/such/page']) {
      await page.goto(address);
      await expect(page.getByRole('heading', {level: 1})).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}

test('the name in the header stays on one line at 320', async ({page}) => {
  await page.setViewportSize({width: 320, height: 600});
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  expect((await page.getByRole('link', {name: 'Superior Builds'}).boundingBox())!.height).toBeLessThanOrEqual(30);
});

test('the footer leads to the guides and the glossary', async ({page}) => {
  await page.goto('/');
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', {name: 'Glossary'})).toBeVisible();
  await footer.getByRole('link', {name: 'Guides'}).click();
  await expect(page).toHaveURL('/guides/how-builds-work');
});

test('the footer leads to the saved builds and backups', async ({page}) => {
  await page.goto('/');
  await page.getByRole('contentinfo').getByRole('link', {name: 'Your builds and backups'}).click();
  await expect(page).toHaveURL('/my-builds');
});

test.describe('More on a phone', () => {
  test.use({viewport: {width: 390, height: 844}, hasTouch: true});
  test('leads to the saved builds and backups', async ({page}) => {
    await page.goto('/');
    await page.getByRole('button', {name: 'More'}).click();
    await page.getByRole('link', {name: 'Your builds and backups'}).click();
    await expect(page).toHaveURL('/my-builds');
  });
});

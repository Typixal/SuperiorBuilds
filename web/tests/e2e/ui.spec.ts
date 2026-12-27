import {expect, test, type Page} from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.goto('/dev/ui');
  // Some tests measure at once, so the page has to be complete.
  await expect(page.getByRole('link', {name: /Kensei/})).toBeVisible();
});

const focusIn = (page: Page, name: string) => page.getByRole('dialog', {name}).evaluate(box => box.contains(document.activeElement));

for (const name of ['dialog', 'sheet']) {
  const title = `An example ${name}`;
  test.describe(name, () => {
    test('keeps the focus inside, closes on Escape and gives the focus back', async ({page}) => {
      const opener = page.getByRole('button', {name: `Open the ${name}`});
      await opener.click();
      const box = page.getByRole('dialog', {name: title});
      await expect(box).toBeVisible();
      for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        expect(await focusIn(page, title)).toBe(true);
      }
      await page.keyboard.press('Escape');
      await expect(box).toBeHidden();
      await expect(opener).toBeFocused();
    });
    test('closes with its button and with a click outside, but not with one inside', async ({page}) => {
      const opener = page.getByRole('button', {name: `Open the ${name}`}), box = page.getByRole('dialog', {name: title});
      await opener.click();
      await box.getByRole('button', {name: 'Close'}).click();
      await expect(box).toBeHidden();
      await expect(opener).toBeFocused();
      await opener.click();
      await box.getByRole('heading').click();
      await expect(box).toBeVisible();
      await page.mouse.click(5, 5);
      await expect(box).toBeHidden();
    });
  });
}

test('a switch is one tab stop and moves with the arrow keys', async ({page}) => {
  const group = page.getByRole('radiogroup', {name: 'Builder mode'}), simple = group.getByRole('radio', {name: 'Simple'}), advanced = group.getByRole('radio', {name: 'Advanced'});
  await simple.focus();
  await page.keyboard.press('ArrowRight');
  await expect(advanced).toBeFocused();
  await expect(advanced).toBeChecked();
  await expect(simple).not.toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(simple).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(advanced).toBeChecked();
  await page.keyboard.press('Tab');
  expect(await group.evaluate(box => box.contains(document.activeElement))).toBe(false);
});

test('a number counts to its new value', async ({page}) => {
  const number = page.getByTestId('count');
  await expect(number).toHaveText('764');
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, {seen});
    new MutationObserver(() => seen.push(document.querySelector('[data-testid=count]')!.textContent!)).observe(document.querySelector('[data-testid=count]')!, {characterData: true, subtree: true, childList: true});
  });
  await page.getByRole('button', {name: 'Change the number'}).click();
  await expect(number).toHaveText('2,294');
  const seen = await page.evaluate(() => (window as unknown as {seen: string[]}).seen);
  expect(seen.length).toBeGreaterThan(3);
  const steps = seen.map(x => Number(x.replace(',', '')));
  expect(steps).toEqual([...steps].sort((a, b) => a - b));
});

test('with reduced motion a number changes at once', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.getByRole('button', {name: 'Change the number'}).click();
  expect(await page.getByTestId('count').textContent()).toBe('2,294');
});

test('pictures come from the packs', async ({page}) => {
  const picture = page.getByRole('img', {name: 'Ripping Flesh'}).first();
  await page.getByRole('heading', {name: 'Pictures and words'}).scrollIntoViewIfNeeded();
  await expect(picture).toHaveAttribute('src', /^data:image\/png/);
  await expect(picture).toHaveCSS('image-rendering', 'pixelated');
});

test('a term explains itself on focus and on hover', async ({page}) => {
  const term = page.getByRole('button', {name: 'Laceration'}), meaning = page.getByRole('tooltip');
  await expect(meaning).toBeHidden();
  await term.focus();
  await expect(meaning).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(meaning).toBeHidden();
  await term.hover();
  await expect(meaning).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(meaning).toBeHidden();
});

for (const width of [320, 390]) test(`nothing is cut off at ${width}, and controls are big enough`, async ({page}) => {
  await page.setViewportSize({width, height: 800});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const small = await page.locator('main :is(button, select, input, a, [role=radio]):visible').evaluateAll(all => all.filter(e => !e.hasAttribute('data-inline') && e.getBoundingClientRect().height < 43.5).map(e => e.outerHTML.slice(0, 90)));
  expect(small).toEqual([]);
});

test('a field and a dropdown side by side are equally high', async ({page}) => {
  const heights = await page.locator('main label:has([type=search]), main label:has(select)').evaluateAll(all => all.map(e => e.lastElementChild!.getBoundingClientRect().height));
  expect(new Set(heights)).toEqual(new Set([44]));
});

test('a filter that is not chosen stands out from the page in light mode', async ({page}) => {
  await page.emulateMedia({colorScheme: 'light'});
  const chip = page.getByRole('button', {name: 'Class builds'});
  await expect(chip).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(chip).toHaveCSS('border-top-color', 'rgb(211, 215, 226)');
});

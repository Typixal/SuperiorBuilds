import type {Page} from '@playwright/test';

/** Opens a ready build in a step of the Builder, as if the tab had it open before. `change` is code that gets the build as `b`, and `n` says which build: 0 is "Execution chain". */
export async function open(page: Page, step: string, {n = 0, change = ''} = {}) {
  await page.goto('/no/such/page');
  await page.evaluate(async ([n, change]) => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    const b = {...await engine.readyBuild(n as number), id: 'test'};
    new Function('b', change as string)(b);
    sessionStorage.setItem('sb:open', JSON.stringify({build: b}));
  }, [n, change] as const);
  await page.goto(`/build/${step}`);
}
export const main = (page: Page) => page.getByRole('main');
/** The damage, in the bar or in the panel. */
export const dps = (page: Page) => page.getByTestId('dps');
export const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('build:test') ?? 'null')?.build);

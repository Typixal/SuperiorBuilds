import {expect, test} from '@playwright/test';

test('the engine answers in the browser, also while it ranks a long list', async ({page}) => {
  await page.goto('/glossary');
  const {dps, order, ranked} = await page.evaluate(async () => {
    const engine: typeof import('../../src/engine/client') = await import(/* @vite-ignore */ `${location.origin}/src/engine/client.ts`);
    const build = await engine.readyBuild(0), order: string[] = [];
    const ranking = engine.rank(build, {kind: 'passive'}).then(gains => { order.push('rank'); return gains; });
    const {report} = await engine.evaluate(build);
    order.push('evaluate');
    return {dps: Math.round(report.dps), ranked: Object.keys(await ranking).length, order};
  });
  expect(dps).toBe(764);
  expect(ranked).toBe(677);
  expect(order).toEqual(['evaluate', 'rank']);
});

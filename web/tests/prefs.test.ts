// @vitest-environment jsdom
import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
  vi.stubGlobal('matchMedia', () => ({matches: false, addEventListener() {}, removeEventListener() {}}));
});
afterEach(() => vi.restoreAllMocks());

const fresh = async () => renderHook((await import('../src/state/prefs')).usePrefs);

test('Simple is the default and Advanced is remembered', async () => {
  const {result} = await fresh();
  expect(result.current.advanced).toBe(false);
  act(() => result.current.setAdvanced(true));
  expect(result.current.advanced).toBe(true);
  vi.resetModules();
  expect((await fresh()).result.current.advanced).toBe(true);
});

test('every part of the page sees the same choice', async () => {
  const {usePrefs} = await import('../src/state/prefs');
  const one = renderHook(usePrefs), two = renderHook(usePrefs);
  act(() => one.result.current.setAdvanced(true));
  expect(two.result.current.advanced).toBe(true);
});

test('a blocked storage does not break the switches', async () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw Error('blocked'); });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
  const {result} = await fresh();
  act(() => result.current.flipTheme());
  act(() => result.current.setAdvanced(true));
  expect(result.current).toMatchObject({theme: 'light', advanced: true});
  expect(document.documentElement.dataset.theme).toBe('light');
});

test('the menu starts folded, and is remembered', async () => {
  const {result} = await fresh();
  expect(result.current.menu).toBe(false);
  act(() => result.current.setMenu(true));
  vi.resetModules();
  expect((await fresh()).result.current.menu).toBe(true);
});

test('the results are a bar in Simple and a panel in Advanced, and each mode remembers its own choice', async () => {
  const {result} = await fresh();
  expect(result.current.panel).toBe(false);
  act(() => result.current.setPanel(true));
  act(() => result.current.setAdvanced(true));
  expect(result.current.panel).toBe(true);
  act(() => result.current.setPanel(false));
  expect(result.current.panel).toBe(false);
  act(() => result.current.setAdvanced(false));
  expect(result.current.panel).toBe(true);
  vi.resetModules();
  const {result: later} = await fresh();
  expect(later.current.panel).toBe(true);
  act(() => later.current.setAdvanced(true));
  expect(later.current.panel).toBe(false);
});

test('which sections are open is remembered, and damaged notes about it are left out', async () => {
  const {result} = await fresh();
  expect(result.current.folds).toEqual({});
  act(() => result.current.setFolds({stats: true}));
  act(() => result.current.setFolds({parts: false}));
  vi.resetModules();
  expect((await fresh()).result.current.folds).toEqual({stats: true, parts: false});
  localStorage.setItem('sb:folds', '[oh');
  localStorage.setItem('sb:results', 'null');
  vi.resetModules();
  const {result: later} = await fresh();
  expect(later.current).toMatchObject({folds: {}, panel: false});
});

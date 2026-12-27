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

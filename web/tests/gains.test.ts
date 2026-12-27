// @vitest-environment jsdom
import {act, cleanup, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import type {Build, Place} from '../src/engine/types';

const engine = vi.hoisted(() => ({rank: vi.fn(), rankThese: vi.fn(), isReplaced: () => false}));
vi.mock('../src/engine/client', () => engine);

const items: Place = {kind: 'weapon', n: 0}, made: Place = {kind: 'modular', on: 'weapon'};
const make = (name: string) => ({id: 'same', name}) as Build;
let answers: (() => void)[], useGains: typeof import('../src/state/useGains').useGains;
/** Lets the engine give its next answer: `{x: 1}` for the first, `{x: 2}` for the second, and so on. */
const next = () => act(async () => { answers.shift()!(); await Promise.resolve(); });

beforeEach(async () => {
  let n = 0;
  answers = [];
  engine.rank.mockReset().mockImplementation(() => new Promise(done => { answers.push(() => done({x: ++n})); }));
  vi.resetModules();
  ({useGains} = await import('../src/state/useGains'));
});
afterEach(cleanup);

test('the numbers of a list come from one build, and say so when the build has changed since', async () => {
  const {result, rerender} = renderHook(({build}) => useGains(build, [items, made]).all('weapon', [items, made]), {initialProps: {build: make('a')}});
  expect(result.current).toBeUndefined();
  await next();
  expect(result.current, 'half an answer is none').toBeUndefined();
  await next();
  expect(result.current).toEqual({gains: [{x: 1}, {x: 2}], old: false});

  rerender({build: make('b')});
  expect(result.current).toEqual({gains: [{x: 1}, {x: 2}], old: true});
  await next();
  expect(result.current, 'the first new answer is not mixed with the second old one').toEqual({gains: [{x: 1}, {x: 2}], old: true});
  await next();
  expect(result.current).toEqual({gains: [{x: 3}, {x: 4}], old: false});
});

test('two lists that rank the same place for different builds both get their answer', async () => {
  // As the engine client does: a newer request from the same list drops the one before it.
  const newest = new Map<string, object>(), dropped = new Error('Ranked again since.');
  engine.isReplaced = ((error: unknown) => error === dropped) as never;
  engine.rank.mockImplementation((build: Build, _: Place, list: string) => {
    const me = {};
    newest.set(list, me);
    return new Promise((done, fail) => { answers.push(() => newest.get(list) === me ? done({x: build.name}) : fail(dropped)); });
  });
  const one = renderHook(({build}) => useGains(build, [items]).of(items), {initialProps: {build: make('kept')}});
  const two = renderHook(({build}) => useGains(build, [items]).of(items), {initialProps: {build: make('kept')}});
  one.rerender({build: make('trial')});
  while (answers.length) await next();
  expect([one.result.current, two.result.current]).toEqual([{x: 'trial'}, {x: 'kept'}]);
});

test('a list of own builds is ranked like a place, once for each build', async () => {
  const build = make('a'), own = {id: 'shapes', builds: vi.fn((b: Build) => ({katana: {...b, name: 'katana'}}))};
  engine.rankThese.mockReset().mockResolvedValue({katana: 5});
  const {result, rerender} = renderHook(() => useGains(build, [own]).of(own));
  await act(async () => { await Promise.resolve(); });
  expect(result.current).toEqual({katana: 5});
  rerender();
  expect(own.builds).toHaveBeenCalledTimes(1);
  expect(engine.rankThese).toHaveBeenCalledExactlyOnceWith(build, 'shapes', {katana: {id: 'same', name: 'katana'}}, expect.any(String));
});

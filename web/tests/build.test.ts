// @vitest-environment jsdom
import {act, cleanup, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';
import type {Build, Evaluation} from '../src/engine/types';

/** The damage in these tests is ten for each letter of the notes. A build with "stuck" in its notes cannot be worked out. */
const dps = (build: Build) => build.notes.length * 10;
const engine = vi.hoisted(() => ({evaluate: vi.fn(), tidy: vi.fn(), summaries: vi.fn()}));
vi.mock('../src/engine/client', () => engine);

const make = (name: string, id = '') => ({id, name, notes: '', classes: []}) as unknown as Build;
const note = (text: string) => (b: Build) => { b.notes = text; };
const stored = (id: string): Build => JSON.parse(localStorage.getItem(`build:${id}`)!).build;
const builds = () => Object.keys(localStorage).filter(key => key.startsWith('build:'));

let state: typeof import('../src/state/build');
/** The page as it is after a reload. Storage stays as it was. */
async function reload() {
  cleanup();
  vi.resetModules();
  state = await import('../src/state/build');
  const {result} = renderHook(state.useBuild);
  await settle();
  return result;
}
const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  engine.evaluate.mockReset().mockImplementation(async (build: Build) => {
    if (build.notes.includes('stuck')) throw Error('The damage engine took too long.');
    return {report: {dps: dps(build)}} as Evaluation;
  });
  engine.tidy.mockReset().mockImplementation(async (all: Build[]) => ({builds: all, skipped: 0}));
  engine.summaries.mockReset().mockImplementation(async (all: Build[]) => all.map(b => ({id: b.id, name: b.name, classes: [], dps: dps(b), target: ''})));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('with nothing saved, no build is open', async () => {
  const now = await reload();
  expect(now.current).toMatchObject({build: null, result: null, trial: null, error: null, loading: false, working: false});
  act(() => now.current.change(note('a')));
  act(() => now.current.undo());
  act(() => now.current.keep());
  expect(now.current.build).toBeNull();
});

test('an opened build is worked out, and saved only after a change', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  expect(now.current).toMatchObject({working: true, result: null});
  await settle(1000);
  expect(now.current).toMatchObject({working: false, result: {report: {dps: 0}, before: null}});
  expect(builds()).toEqual([]);
  act(() => now.current.change(note('ab')));
  await settle(1000);
  expect(now.current.result!.report.dps).toBe(20);
  expect(stored(now.current.build!.id).notes).toBe('ab');
});

test('the player can see whether a build is saved, and save one that has not changed', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  await settle(1000);
  expect(now.current.saved).toBe(false);
  act(() => now.current.saveNow());
  expect(now.current.saved).toBe(true);
  expect(stored(now.current.build!.id).name).toBe('A');
  act(() => now.current.tryIt(note('ab'), 'Enigma'));
  expect(now.current.saved, 'a trial is not').toBe(false);
  act(() => now.current.saveNow());
  expect(now.current).toMatchObject({saved: true, trial: null});
  expect(stored(now.current.build!.id).notes).toBe('ab');
  const later = await reload();
  await settle(1000);
  expect(later.current.saved).toBe(true);
  act(() => later.current.change(note('abc')));
  expect(later.current.saved).toBe(false);
  await settle(1000);
  expect(later.current.saved).toBe(true);
});

test('a build that cannot be saved does not say that it is', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('full'); });
  act(() => now.current.saveNow());
  expect(now.current.saved).toBe(false);
  expect(now.current.notSaved).not.toBeNull();
});

test('three quick changes save once', async () => {
  const now = await reload(), set = vi.spyOn(Storage.prototype, 'setItem');
  act(() => now.current.open(make('A')));
  for (const text of ['a', 'ab', 'abc']) {
    act(() => now.current.change(note(text)));
    await settle(50);
  }
  await settle(1000);
  expect(set.mock.calls.filter(([key]) => key.startsWith('build:'))).toHaveLength(1);
  expect(stored(now.current.build!.id).notes).toBe('abc');
});

test('the last change wins, also when an earlier answer comes later', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  await settle();
  const answers: Record<string, () => void> = {};
  engine.evaluate.mockImplementation((build: Build) => new Promise(done => { answers[build.notes] = () => done({report: {dps: dps(build)}}); }));
  for (const text of ['a', 'ab', 'abc']) act(() => now.current.change(note(text)));
  answers.abc();
  await settle();
  expect(now.current).toMatchObject({working: false, result: {report: {dps: 30}}});
  answers.a();
  answers.ab();
  await settle();
  expect(now.current.result!.report.dps).toBe(30);
});

test('an edit that changes nothing is not a step', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('')));
  await settle(1000);
  expect(now.current.canUndo).toBe(false);
  expect(builds()).toEqual([]);
});

test('trying shows the damage before and after, and does not save', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('a')));
  await settle(1000);
  act(() => now.current.tryIt(note('abc'), 'Enigma'));
  await settle(1000);
  expect(now.current).toMatchObject({build: {notes: 'a'}, trial: {label: 'Enigma', build: {notes: 'abc'}}, result: {report: {dps: 30}, before: 10}});
  expect(stored(now.current.build!.id).notes).toBe('a');

  act(() => now.current.tryIt(b => { b.notes += 'b'; }, 'Blood Echo'));
  await settle(1000);
  expect(now.current, 'a second trial starts from the kept build').toMatchObject({trial: {label: 'Blood Echo', build: {notes: 'ab'}}, result: {report: {dps: 20}, before: 10}});

  act(() => now.current.drop());
  await settle(1000);
  expect(now.current).toMatchObject({build: {notes: 'a'}, trial: null, result: {report: {dps: 10}, before: null}});
  expect(stored(now.current.build!.id).notes).toBe('a');
});

test('keeping a trial saves it, and undo goes back one step', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('a')));
  act(() => now.current.tryIt(note('abc'), 'Enigma'));
  act(() => now.current.keep());
  await settle(1000);
  expect(now.current).toMatchObject({build: {notes: 'abc'}, trial: null, result: {report: {dps: 30}, before: null}});
  expect(stored(now.current.build!.id).notes).toBe('abc');

  act(() => now.current.undo());
  await settle(1000);
  expect(now.current).toMatchObject({build: {notes: 'a'}, result: {report: {dps: 10}}, canUndo: true, canRedo: true});
  expect(stored(now.current.build!.id).notes).toBe('a');
  act(() => now.current.redo());
  await settle(1000);
  expect(now.current).toMatchObject({build: {notes: 'abc'}, canRedo: false});
});

test('undo during a trial only ends the trial', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('a')));
  act(() => now.current.tryIt(note('abc'), 'Enigma'));
  expect(now.current).toMatchObject({canUndo: true, canRedo: false});
  act(() => now.current.undo());
  expect(now.current).toMatchObject({build: {notes: 'a'}, trial: null, canUndo: true});
});

test('a change during a trial builds on what is shown', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.tryIt(note('ab'), 'Enigma'));
  act(() => now.current.change(b => { b.notes += 'c'; }));
  expect(now.current).toMatchObject({build: {notes: 'abc'}, trial: null});
  act(() => now.current.undo());
  expect(now.current.build!.notes).toBe('ab');
});

test('when the engine fails, the last result stays with the message, and undo brings back a good one', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('ab')));
  await settle();
  act(() => now.current.change(note('stuck')));
  await settle();
  expect(now.current).toMatchObject({working: false, error: 'The damage engine took too long.', result: {report: {dps: 20}}});
  act(() => now.current.tryIt(note('abc'), 'Enigma'));
  await settle();
  expect(now.current, 'a trial can still be worked out').toMatchObject({error: null, result: {report: {dps: 30}, before: null}});
  act(() => now.current.drop());
  act(() => now.current.undo());
  await settle();
  expect(now.current).toMatchObject({error: null, result: {report: {dps: 20}}});
});

test('a full storage sets a message, and changes still work', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('QuotaExceededError'); });
  act(() => now.current.change(note('a')));
  await settle(1000);
  expect(now.current.notSaved).toMatch(/no room/);
  act(() => now.current.change(note('ab')));
  await settle(1000);
  expect(now.current).toMatchObject({build: {notes: 'ab'}, result: {report: {dps: 20}}});

  full.mockRestore();
  act(() => now.current.change(note('abc')));
  await settle(1000);
  expect(now.current.notSaved).toBeNull();
  expect(stored(now.current.build!.id).notes).toBe('abc');
});

test('a browser that blocks its storage says so, and changes still work', async () => {
  const blocked = {configurable: true, get() { throw Error('SecurityError'); }};
  const keep = [Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!, Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')!];
  Object.defineProperties(globalThis, {localStorage: blocked, sessionStorage: blocked});
  try {
    const now = await reload();
    expect(now.current).toMatchObject({build: null, loading: false});
    act(() => now.current.open(make('A')));
    act(() => now.current.change(note('a')));
    await settle(1000);
    expect(now.current).toMatchObject({build: {notes: 'a'}, result: {report: {dps: 10}}});
    expect(now.current.notSaved).toMatch(/blocks/);
    expect(await state.savedBuilds()).toEqual({builds: [], message: null});
  } finally {
    Object.defineProperties(globalThis, {localStorage: keep[0], sessionStorage: keep[1]});
  }
});

test('leaving the page saves at once', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('a')));
  act(() => { dispatchEvent(new Event('pagehide')); });
  expect(stored(now.current.build!.id).notes).toBe('a');
});

test('opening another build saves the last change of the first, and the two stay apart', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('a')));
  const first = now.current.build!.id;
  act(() => now.current.tryIt(note('not kept'), 'Enigma'));
  act(() => now.current.open(make('B')));
  expect(now.current).toMatchObject({build: {name: 'B'}, trial: null, result: null, canUndo: false});
  act(() => now.current.change(note('b')));
  await settle(1000);
  expect(stored(first)).toMatchObject({name: 'A', notes: 'a'});
  expect(builds()).toHaveLength(2);
});

test('after closing, nothing is open and a deleted build does not come back', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  act(() => now.current.change(note('a')));
  const {id} = now.current.build!;
  act(() => now.current.close());
  expect(now.current).toMatchObject({build: null, result: null, working: false, canUndo: false});
  expect(stored(id).notes).toBe('a');
  localStorage.removeItem(`build:${id}`);
  await settle(1000);
  expect(builds()).toEqual([]);
});

test('a reload keeps the open build, saved or not', async () => {
  localStorage.setItem('build:old', JSON.stringify({at: 1, build: make('Old', 'old')}));
  let now = await reload();
  expect(now.current.build!.name, 'the last saved one on a new visit').toBe('Old');
  act(() => now.current.open(make('Just opened')));
  now = await reload();
  expect(now.current.build!.name).toBe('Just opened');
  act(() => now.current.change(note('a')));
  await settle(1000);
  localStorage.setItem('build:newer', JSON.stringify({at: Date.now() + 1e6, build: make('From another tab', 'newer')}));
  now = await reload();
  expect(now.current.build).toMatchObject({name: 'Just opened', notes: 'a'});
});

test('a build that is not saved survives two reloads', async () => {
  let now = await reload();
  act(() => now.current.open(make('Just opened')));
  await reload();
  now = await reload();
  expect(now.current.build!.name).toBe('Just opened');
});

test('a reload shows what another tab saved for the same build', async () => {
  localStorage.setItem('build:one', JSON.stringify({at: 1, build: make('One', 'one')}));
  await reload();
  localStorage.setItem('build:one', JSON.stringify({at: 2, build: make('Renamed', 'one')}));
  const now = await reload();
  expect(now.current.build!.name).toBe('Renamed');
});

test('the message that nothing is saved stays when another build is opened', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('QuotaExceededError'); });
  act(() => now.current.change(note('a')));
  act(() => now.current.open(make('B')));
  expect(now.current).toMatchObject({build: {name: 'B'}, notSaved: expect.stringMatching(/no room/)});
});

test('a build saved by an older version is filled in before it opens', async () => {
  localStorage.setItem('build:old', JSON.stringify({at: 1, build: {id: 'old', name: 'Old', classes: []}}));
  engine.tidy.mockImplementation(async (all: Build[]) => ({builds: all.map(b => ({...make(''), ...b})), skipped: 0}));
  const now = await reload();
  expect(now.current.build).toEqual(make('Old', 'old'));
  await act(() => state.openSaved('old'));
  expect(now.current.build).toEqual(make('Old', 'old'));
  await expect(state.openSaved('gone')).rejects.toThrow(/no longer there/);
});

test('when the engine cannot read the last build, the page says why', async () => {
  localStorage.setItem('build:old', JSON.stringify({at: 1, build: make('Old', 'old')}));
  engine.tidy.mockRejectedValue(Error('The damage engine could not start.'));
  const now = await reload();
  expect(now.current).toMatchObject({build: null, loading: false, error: 'The damage engine could not start.'});
  expect(builds()).toEqual(['build:old']);
});

test('a damaged entry is set aside with a message, and the other builds still load', async () => {
  localStorage.setItem('build:good', JSON.stringify({at: 1, build: make('Good', 'good')}));
  localStorage.setItem('build:cut', '{"at":2,"bui');
  localStorage.setItem('build:odd', JSON.stringify({at: 3, build: make('Odd', 'odd')}));
  engine.summaries.mockImplementation(async (all: Build[]) => all.map(b => b.id === 'odd' ? {id: b.id, damaged: true} : {id: b.id, name: b.name}));
  await reload();
  const {builds: list, message} = await state.savedBuilds();
  expect(list.map(b => b.id)).toEqual(['good']);
  expect(message).toMatch(/set aside/);
  expect(builds()).toEqual(['build:good']);
  expect(Object.keys(localStorage).filter(key => key.startsWith('damaged:'))).toHaveLength(2);
});

test('a trial that the player goes on with stays on trial, and is kept when the page closes', async () => {
  const now = await reload();
  act(() => now.current.open(make('A', 'a')));
  act(() => now.current.tryIt(note('abc'), 'three letters'));
  act(() => now.current.goOn());
  await settle(1000);
  expect(now.current).toMatchObject({trial: {label: 'three letters'}, result: {before: 0, report: {dps: 30}}});
  expect(builds()).toEqual([]);
  act(() => { dispatchEvent(new Event('pagehide')); });
  expect(stored('a').notes).toBe('abc');
});

test('how the damage is counted can change under a trial, which stays one', async () => {
  const now = await reload();
  act(() => now.current.open(make('A', 'a')));
  act(() => now.current.tryIt(note('abc'), 'three letters'));
  act(() => now.current.adjust(b => { b.exploits = true; }));
  await settle(1000);
  expect(now.current.trial).toMatchObject({label: 'three letters', build: {notes: 'abc', exploits: true}});
  expect(now.current.build).toMatchObject({notes: '', exploits: true});
  expect(stored('a')).toMatchObject({notes: '', exploits: true});
  act(() => now.current.undo());
  expect(now.current, 'first the trial goes').toMatchObject({trial: null, build: {notes: '', exploits: true}});
  act(() => now.current.undo());
  expect(now.current.build!.exploits).toBeUndefined();
  act(() => now.current.adjust(b => { b.exploits = true; }));
  expect(now.current.build!.exploits, 'also without a trial').toBe(true);
});

test('choices that follow each other go back one at a time, and each is on trial again', async () => {
  const now = await reload();
  act(() => now.current.open(make('A', 'a')));
  act(() => now.current.tryNext(note('a'), 'one'));
  act(() => now.current.tryNext(note('ab'), 'two'));
  act(() => now.current.tryNext(note('abc'), 'three'));
  await settle(1000);
  expect(now.current).toMatchObject({trial: {label: 'three', build: {notes: 'abc'}}, build: {notes: 'ab'}, result: {before: 20, report: {dps: 30}}});
  act(() => now.current.drop());
  await settle(1000);
  expect(now.current).toMatchObject({trial: {label: 'two', build: {notes: 'ab'}}, build: {notes: 'a'}, result: {before: 10, report: {dps: 20}}});
  expect(stored('a').notes, 'the last one is on trial, so it is not saved').toBe('a');
  act(() => now.current.undo());
  expect(now.current).toMatchObject({trial: {label: 'one'}, build: {notes: ''}});
  act(() => now.current.undo());
  expect(now.current).toMatchObject({trial: null, build: {notes: ''}, canUndo: false});
});

test('after another change the choices before it are kept', async () => {
  const now = await reload();
  act(() => now.current.open(make('A', 'a')));
  act(() => now.current.tryNext(note('a'), 'one'));
  act(() => now.current.tryNext(note('ab'), 'two'));
  act(() => now.current.keep());
  act(() => now.current.tryIt(note('abc'), 'an item'));
  act(() => now.current.drop());
  expect(now.current).toMatchObject({trial: null, build: {notes: 'ab'}});
  act(() => now.current.undo());
  expect(now.current.build!.notes).toBe('a');
  act(() => now.current.undo());
  expect(now.current.build!.notes).toBe('');
});

const put = (id: string, name: string, at = 1) => localStorage.setItem(`build:${id}`, JSON.stringify({at, build: make(name, id)}));

test('a saved build can be renamed and copied without opening it', async () => {
  put('x', 'X', 2);
  put('y', 'Y', 1);
  const now = await reload();
  state.renameSaved('y', 'New');
  expect(stored('y').name).toBe('New');
  state.copySaved('y');
  expect(state.savedNames().map(b => b.name)).toEqual(['New (copy)', 'X', 'New']);
  expect(now.current.build!.id).toBe('x');
});

test('a new name for the open build shows at once and can be undone', async () => {
  put('x', 'X');
  const now = await reload();
  act(() => now.current.change(note('ab')));
  act(() => state.renameSaved('x', 'New'));
  expect(now.current.build).toMatchObject({name: 'New', notes: 'ab'});
  expect(stored('x')).toMatchObject({name: 'New', notes: 'ab'});
  act(() => now.current.undo());
  expect(now.current.build!.name).toBe('X');
});

test('deleting the open build closes it, and nothing saves it again', async () => {
  put('x', 'X', 2);
  put('y', 'Y', 1);
  const now = await reload();
  act(() => now.current.change(note('ab')));
  act(() => state.removeSaved('x'));
  await settle(1000);
  expect([now.current.build, builds()]).toEqual([null, ['build:y']]);
  state.removeSaved('y');
  expect(builds()).toEqual([]);
});

test('a backup holds the last change, and loading it brings back what is missing', async () => {
  put('x', 'X', 2);
  put('y', 'Y', 1);
  const now = await reload();
  act(() => now.current.change(note('ab')));
  const file = state.backup();
  act(() => state.removeSaved('x'));
  expect(await state.restore(file)).toEqual({added: 1, known: 1, skipped: 0});
  expect(stored('x').notes).toBe('ab');
  await expect(state.restore('nonsense')).rejects.toThrow('That is not a backup of builds.');
});

test('the last change of the damage is known until the next one, and not during a trial', async () => {
  const now = await reload();
  act(() => now.current.open(make('A')));
  await settle();
  expect(now.current.moved).toBeNull();
  act(() => now.current.change(note('ab')));
  await settle();
  expect(now.current.moved).toBe(20);
  act(() => now.current.tryIt(note('abcde'), 'more'));
  await settle();
  expect(now.current.moved).toBeNull();
  act(() => now.current.keep());
  await settle();
  expect(now.current.moved).toBe(30);
  act(() => now.current.undo());
  await settle();
  expect(now.current.moved).toBe(-30);
  act(() => now.current.open(make('B')));
  await settle();
  expect(now.current.moved, 'another build is no change').toBeNull();
});

test('a saved build that is renamed or deleted while the page still opens it does not come back as it was', async () => {
  put('x', 'X', 2);
  put('y', 'Y', 1);
  // The engine takes a moment for its first answer.
  const slow = () => engine.tidy.mockImplementationOnce(async (all: Build[]) => { await new Promise(done => setTimeout(done, 50)); return {builds: all, skipped: 0}; });
  slow();
  const renamed = await reload();
  expect(renamed.current.loading).toBe(true);
  state.renameSaved('x', 'New');
  await settle(100);
  expect(renamed.current.build!.name).toBe('New');
  slow();
  const deleted = await reload();
  state.removeSaved('x');
  await settle(100);
  expect(deleted.current.build!.id).toBe('y');
});

// The open build: its changes, the trial on top of it, undo, saving, and what the engine says about it.
import {useSyncExternalStore} from 'react';
import {evaluate, summaries, tidy} from '../engine/client';
import {history} from '../engine/logic.js';
import {newId, readBackup, saves} from '../engine/saves.js';
import type {Build, Evaluation, Summary} from '../engine/types';
import {edited, type Edit} from './edited';

export {edited};
type Trial = {
  label: string;
  build: Build;
  /** Names what is tried, so that its button can show it. */
  key?: string;
  /** Kept when the page closes, since the player chose "Add to build" or went on to another step. */
  added?: boolean;
};
type State = {
  /** The build as kept, without a trial. Never change it in place. */
  build: Build | null;
  /** Something being tried out. `build` in it is the open build with the trial. */
  trial: Trial | null;
  /** For the build with the trial. `before` is the damage without the trial, and `was` all that is known about it.
   *  While `error` is set, this is the last good answer. */
  result: Evaluation & {before: number | null; was: Evaluation | null} | null;
  /** By how much the last change that was kept has changed the damage. Null before the first one, and during a trial. */
  moved: number | null;
  working: boolean;
  /** What the engine said when it could not work out the build. */
  error: string | null;
  /** Whether the browser has the build as it is now. */
  saved: boolean;
  /** Why the last change is not saved. */
  notSaved: string | null;
  canUndo: boolean;
  canRedo: boolean;
  /** Whether the page still looks for the build that was open before. */
  loading: boolean;
};

const OPEN = 'sb:open', SAVE_AFTER = 250;
const BLOCKED = 'This browser blocks storage for this site, so nothing is saved. Copy the build code to keep your build.';

const NOTHING: State = {
  build: null, trial: null, result: null, moved: null, working: false, error: null, saved: false, notSaved: null, canUndo: false, canRedo: false, loading: false,
};
let state: State = {...NOTHING, loading: true};
const listeners = new Set<() => void>();
function set(change: Partial<State>) {
  state = {...state, ...change};
  for (const tell of listeners) tell();
}
const words = (error: unknown) => error instanceof Error ? error.message : String(error);

// Storage

/** The browser's storage, or null if the browser does not allow it. Then even asking for it fails. */
function allowed(kind: 'localStorage' | 'sessionStorage'): Storage | null {
  try { return globalThis[kind]; } catch { return null; }
}
const storage = allowed('localStorage'), tab = allowed('sessionStorage');
const own = saves(storage ?? {length: 0, key: () => null, getItem: () => null, setItem() { throw Error(BLOCKED); }, removeItem() {}});

/** Notes which build this tab has open, so that a reload finds it. One that is not saved yet is kept whole. */
function remember(build: Build | null, saved = false) {
  try {
    if (build) tab?.setItem(OPEN, JSON.stringify(saved ? {id: build.id} : {build}));
    else tab?.removeItem(OPEN);
  } catch { /* a reload then opens the last saved build */ }
}
function remembered(): {build: Build; saved: boolean} | null {
  try {
    const {id, build} = JSON.parse(tab?.getItem(OPEN) ?? '{}');
    return id ? {build: own.get(id), saved: true} : build ? {build, saved: false} : null;
  } catch { return null; }
}

let unsaved = false, timer: ReturnType<typeof setTimeout> | undefined;
function save() {
  clearTimeout(timer);
  const {build} = state;
  if (!unsaved || !build) return;
  unsaved = false;
  try {
    own.save(build);
    remember(build, true);
    set({saved: true, notSaved: null});
  } catch (error) {
    remember(build);
    set({notSaved: storage ? words(error) : BLOCKED});
  }
}
function leave() {
  if (state.trial?.added) keep();
  save();
}
addEventListener('pagehide', leave);
// Phones often close a hidden page without saying so.
document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

/** The saved builds as they are, newest first, without waiting for the engine. */
export const savedNames = () => (own.list() as Build[]).map(({id, name, classes}) => ({id, name, classes: classes.map(pick => pick?.id).filter(Boolean)}));

/** The saved builds, newest first. `message` says so if one could not be read. */
export async function savedBuilds(): Promise<{builds: Summary[]; message: string | null}> {
  const all = own.list() as Build[], rows = all.length ? await summaries(all) : [];
  for (const row of rows) if (row.damaged) own.setAside(row.id);
  return {builds: rows.filter(row => !row.damaged), message: own.message()};
}

/** A saved build, ready for the engine. */
export async function readSaved(id: string): Promise<Build> {
  const {builds: [build]} = await tidy([own.get(id)]);
  if (!build) throw Error('That build could not be read.');
  return build;
}
export async function openSaved(id: string) {
  const build = await readSaved(id);
  begin(build, true);
  remember(build, true);
}

// The saved builds can be changed without opening them. All of these know about the open one.

/** The page may be reading the build that was open before, so it has to read it anew. */
function again() {
  if (state.loading) void reopen();
}
export function renameSaved(id: string, name: string) {
  if (state.build?.id !== id) {
    own.rename(id, name);
    return again();
  }
  change(b => { b.name = name; });
  save();
}
/** Adds a copy, with the last changes if the build is open. */
export function copySaved(id: string) {
  save();
  own.copy(id);
}
export function removeSaved(id: string) {
  // The open one would save itself again with its next change.
  if (state.build?.id === id) close();
  own.remove(id);
  again();
}
/** The text of a file with all saved builds. */
export function backup(): string {
  save();
  return own.backup();
}
/** Adds the builds of a backup, or of the desktop app's builds.json, and never replaces one. `known` were there already, and `skipped` could not be read. */
export async function restore(text: string): Promise<{added: number; known: number; skipped: number}> {
  const {builds, skipped} = await tidy(readBackup(text));
  save();
  return {...own.add(builds), skipped};
}

let looked = false, tries = 0;
/** After a reload: the build this tab had open, otherwise the last saved one. */
async function reopen() {
  looked = true;
  const mine = ++tries;
  const last = remembered(), found = last ? [last.build] : own.list();
  try {
    const {builds: [build]} = found.length ? await tidy(found) : {builds: []};
    if (!state.loading || mine !== tries) return;
    if (!build) return set({loading: false});
    begin(build, last?.saved ?? true);
    if (!last) remember(build, true);
  } catch (error) {
    if (state.loading && mine === tries) set({loading: false, error: words(error)});
  }
}

// Working out

// Builds are never changed in place, so an answer stays right for as long as its build is around.
const answers = new WeakMap<Build, Promise<Evaluation>>();
/** What the engine says about a build, asked only once. */
export function answer(build: Build): Promise<Evaluation> {
  let known = answers.get(build);
  if (!known) {
    known = evaluate(build);
    answers.set(build, known);
    known.catch(() => answers.delete(build));
  }
  return known;
}

let newest = 0;
/** The last kept build that was worked out, to tell what the next change does. */
let settled: {build: Build; dps: number; moved: number | null} | null = null;
async function workOut() {
  const {build, trial} = state, mine = ++newest;
  if (!build) return;
  set({working: true});
  try {
    // Without the trial the build may be one that the engine cannot work out. The trial can still be shown then.
    const before = trial && answer(build).catch(() => null);
    const now = await answer(trial?.build ?? build), was = await before || null, result = {...now, before: was?.report.dps ?? null, was};
    if (mine !== newest) return;
    if (!trial && settled?.build !== build) settled = {build, dps: now.report.dps, moved: settled && now.report.dps - settled.dps};
    set({result, moved: trial ? null : settled!.moved, working: false, error: null});
  } catch (error) {
    if (mine === newest) set({working: false, error: words(error)});
  }
}

// Changes

let steps = history();
/** The choices that `tryNext` made before the one on trial, each with the build it was tried on. */
let earlier: {build: Build; trial: Trial}[] = [];
function show(build: Build) {
  const [canUndo, canRedo] = steps.can();
  set({build, trial: null, canUndo, canRedo});
}
function saveSoon() {
  unsaved = true;
  set({saved: false});
  clearTimeout(timer);
  timer = setTimeout(save, SAVE_AFTER);
}
/** Shows a new state of the open build, saves it soon, and works it out. */
function put(build: Build) {
  show(build);
  saveSoon();
  void workOut();
}
const same = (a: Build, b: Build) => JSON.stringify(a) === JSON.stringify(b);

/** Changes the open build. `edit` may change the copy it gets. A trial is kept first, since the player sees the build with it. */
function change(edit: Edit) {
  keep();
  const {build} = state;
  if (!build) return;
  const next = edited(build, edit);
  if (same(next, build)) return;
  steps.add(next);
  put(next);
}
/** Changes how the damage is counted, such as the target. What is on trial stays on trial. */
function adjust(edit: Edit) {
  const {build, trial} = state;
  if (!build || !trial) return change(edit);
  const next = edited(build, edit);
  if (same(next, build)) return;
  steps.add(next);
  earlier = [];
  set({build: next, trial: {...trial, build: edited(trial.build, edit)}});
  saveSoon();
  void workOut();
}
/** The player goes on to another step. A trial stays one, but closing the page no longer throws it away. */
function goOn() {
  if (state.trial) set({trial: {...state.trial, added: true}});
}
/** Shows a change without keeping it. It takes the place of an earlier trial. */
function tryIt(edit: Edit, label: string, more: Pick<Trial, 'key' | 'added'> = {}) {
  const {build} = state;
  if (!build) return;
  earlier = [];
  set({trial: {...more, label, build: edited(build, edit)}, canUndo: true, canRedo: false});
  void workOut();
}
/** The same for one of several choices that follow each other, such as the material of a weapon after its shape. The one before it is
 *  kept, and is on trial again when this one is dropped. */
function tryNext(edit: Edit, label: string, more: Pick<Trial, 'key'> = {}) {
  const {build, trial} = state, before = build && trial ? [...earlier, {build, trial}] : [];
  keep();
  tryIt(edit, label, more);
  earlier = before;
}
function keep() {
  const {build, trial} = state;
  earlier = [];
  if (!build || !trial) return;
  if (same(trial.build, build)) return drop();
  steps.add(trial.build);
  put(trial.build);
}
function drop() {
  const {build, trial} = state;
  if (!build || !trial) return;
  const last = earlier.at(-1);
  if (last) {
    earlier = earlier.slice(0, -1);
    steps.undo();
    set({...last, canUndo: true, canRedo: false});
    saveSoon();
    return void workOut();
  }
  show(build);
  void workOut();
}
function undo() {
  if (state.trial) return drop();
  const build = steps.undo();
  if (build) put(build);
}
function redo() {
  const build = state.trial ? undefined : steps.redo();
  if (build) put(build);
}

/** Saves the build at once, with what is on trial and also if nothing has changed. */
function saveNow() {
  keep();
  unsaved = true;
  save();
}

function begin(build: Build, saved = false) {
  save();
  steps = history();
  steps.add(build);
  earlier = [];
  settled = null;
  state = {...NOTHING, saved, notSaved: state.notSaved};
  show(build);
  void workOut();
}
/** Opens a new, ready or imported build in place of the open one. A trial is not kept. The new build is saved with its first change. */
function open(given: Build) {
  const build = given.id ? given : {...given, id: newId()};
  begin(build);
  remember(build);
}
/** Leaves no build open. To delete the open build, close it first, or its last change would save it again. */
function close() {
  save();
  steps = history();
  newest++;
  remember(null);
  set(NOTHING);
}

/** After an error: works the build out again, or looks again for the one that was open. */
function retry() {
  if (state.build) return void workOut();
  set({loading: true, error: null});
  void reopen();
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  if (!looked) void reopen();
  return () => { listeners.delete(tell); };
}
const actions = {change, adjust, tryIt, tryNext, keep, goOn, drop, undo, redo, saveNow, open, close, retry};

/** The open build, the same in every part of the page. */
export function useBuild() {
  const now = useSyncExternalStore(subscribe, () => state);
  // What is on trial is not saved.
  return {...now, saved: now.saved && !now.trial, ...actions};
}

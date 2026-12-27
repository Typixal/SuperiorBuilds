import {useSyncExternalStore} from 'react';

export type Theme = 'dark' | 'light';

const THEME = 'sb:theme', ADVANCED = 'sb:advanced', MENU = 'sb:menu', RESULTS = 'sb:results', FOLDS = 'sb:folds';
const device = matchMedia('(prefers-color-scheme: light)');
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* the choice lasts until the page closes */ }
}

/** Choices by name, or none if they are damaged. */
function readAll(key: string): Record<string, boolean> {
  try {
    const all = JSON.parse(read(key) ?? '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch { return {}; }
}

const saved = read(THEME);
let chosen: Theme | null = saved === 'dark' || saved === 'light' ? saved : null;
let prefs = {theme: theme(), advanced: read(ADVANCED) === '1', menu: read(MENU) === '1', results: readAll(RESULTS), folds: readAll(FOLDS)};

function theme(): Theme {
  return chosen ?? (device.matches ? 'light' : 'dark');
}

function update(change: Partial<typeof prefs>) {
  prefs = {...prefs, ...change};
  document.documentElement.dataset.theme = prefs.theme;
  for (const tell of listeners) tell();
}

device.addEventListener('change', () => update({theme: theme()}));

function flipTheme() {
  chosen = prefs.theme === 'dark' ? 'light' : 'dark';
  write(THEME, chosen);
  update({theme: chosen});
}

function setAdvanced(on: boolean) {
  write(ADVANCED, on ? '1' : '0');
  update({advanced: on});
}

function setMenu(on: boolean) {
  write(MENU, on ? '1' : '0');
  update({menu: on});
}

/** Shows the results in full, or as a bar, in the mode that is on. */
function setPanel(on: boolean) {
  const results = {...prefs.results, [prefs.advanced ? 'advanced' : 'simple']: on};
  write(RESULTS, JSON.stringify(results));
  update({results});
}

function setFolds(change: Record<string, boolean>) {
  const folds = {...prefs.folds, ...change};
  write(FOLDS, JSON.stringify(folds));
  update({folds});
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}

/** What the player chose about the site, the same in every part of the page: the theme, Simple or Advanced, whether the menu of the Builder is
 *  open and the results show in full, and which of their sections are open. */
export function usePrefs() {
  const {results, ...now} = useSyncExternalStore(subscribe, () => prefs);
  return {...now, panel: (now.advanced ? results.advanced : results.simple) ?? now.advanced, flipTheme, setAdvanced, setMenu, setPanel, setFolds};
}

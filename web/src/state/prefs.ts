import {useSyncExternalStore} from 'react';

export type Theme = 'dark' | 'light';

const THEME = 'sb:theme', ADVANCED = 'sb:advanced';
const device = matchMedia('(prefers-color-scheme: light)');
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function write(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* the choice lasts until the page closes */ }
}

const saved = read(THEME);
let chosen: Theme | null = saved === 'dark' || saved === 'light' ? saved : null;
let prefs = {theme: theme(), advanced: read(ADVANCED) === '1'};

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

function subscribe(tell: () => void) {
  listeners.add(tell);
  return () => { listeners.delete(tell); };
}

/** The theme and the Simple or Advanced switch, the same in every part of the page. */
export function usePrefs() {
  const now = useSyncExternalStore(subscribe, () => prefs);
  return {...now, flipTheme, setAdvanced};
}

import {useEffect, useState} from 'react';
import {guideShown, pageShown} from '../engine/logic.js';
import {getCatalog} from '../engine/client';
import {GUIDES} from './guides';
import {load, loadSettings} from './load';

/** The lists as pages show them. */
export const lists = {
  /** Everything there is, from the engine. Large, so only for the Builder and the database. */
  catalog: () => getCatalog(),
  start: () => load('start'),
  classes: () => load('classes'),
  numbers: () => load('class-numbers'),
  texts: () => load('class-texts'),
  guides: () => load('guides'),
  commands: () => load('commands'),
  terms: () => load('terms'),
  usage: () => load('usage'),
  tables: () => load('tables'),
  /** The guide pages, without those that the settings hide. */
  pages: () => loadSettings().then(settings => GUIDES.filter(g => pageShown(settings, `/pages/${g.name}.html`))),
  /** The ready builds, without those that the settings hide. */
  builds: () => Promise.all([load('builds'), loadSettings()]).then(([builds, settings]) => builds.filter(b => !b.guide || guideShown(settings, b.guide))),
};

const here = new Map<() => Promise<unknown>, unknown>();

/** Fetches a list, so that what uses it later has it from the start. */
export async function preload<T>(get: () => Promise<T>) {
  here.set(get, await get());
}

/** A list from `lists`. Once loaded it is there at once, so that going back to a page does not move it. */
export function useList<T>(get: () => Promise<T>) {
  const [list, setList] = useState(here.get(get) as T | undefined), [error, setError] = useState<string | null>(null), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (list) return;
    let mounted = true;
    get().then(found => {
      here.set(get, found);
      if (mounted) setList(found);
    }, (failure: Error) => { if (mounted) setError(failure.message); });
    return () => { mounted = false; };
  }, [get, list, attempt]);
  return {list, error, retry: () => { setError(null); setAttempt(attempt + 1); }};
}

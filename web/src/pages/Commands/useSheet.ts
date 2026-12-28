import {useEffect, useState} from 'react';
import type {BuildSheet} from '../../data/load';
import {sheetOf} from '../../data/sheet';
import {getCatalog} from '../../engine/client';
import type {Build} from '../../engine/types';
import {answer} from '../../state/build';

/** What is in a build of the player, once the engine has read it. */
export function useSheet(build: Build | null) {
  const [found, setFound] = useState<{of: Build; sheet?: BuildSheet; error?: string} | null>(null), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let here = true;
    if (build) Promise.all([getCatalog(), answer(build)]).then(([catalog, result]) => here && setFound({of: build, sheet: sheetOf(catalog, build, result)}), (error: Error) => here && setFound({of: build, error: error.message}));
    return () => { here = false; };
  }, [build, attempt]);
  // While a changed build is read, the page keeps what it shows.
  return {sheet: build ? found?.sheet : undefined, error: build && found?.of === build ? found.error : undefined, retry: () => { setFound(null); setAttempt(attempt + 1); }};
}

import {useEffect, useId, useReducer} from 'react';
import {isReplaced, rank, rankThese} from '../engine/client';
import type {Build, Place} from '../engine/types';

type Gains = Record<string, number>;
/** What to rank: a place, or changed builds that the page makes itself. Then `id` says all that they depend on besides the build. */
export type Ranking = Place | {id: string; builds: (build: Build) => Record<string, Build>};
type Asked = {answer: Promise<Gains>; gains?: Gains; error?: string};

// Builds are never changed in place, so a ranking stays right for as long as its build is around.
const asked = new WeakMap<Build, Map<string, Asked>>();
/** The last full answer for each list, to show until the one for a changed build is there. */
const latest = new Map<string, Gains[]>();
const idOf = (place: Ranking) => 'id' in place ? place.id : JSON.stringify(place), known = (build: Build, place: Ranking) => asked.get(build)?.get(idOf(place));

function ask(build: Build, place: Ranking, list: string): Promise<unknown> {
  const all = asked.get(build) ?? new Map<string, Asked>(), id = idOf(place), there = all.get(id);
  asked.set(build, all);
  if (there) return there.answer;
  const mine: Asked = {answer: 'id' in place ? rankThese(build, place.id, place.builds(build), list) : rank(build, place, list)};
  all.set(id, mine);
  return mine.answer = mine.answer.then(gains => mine.gains = gains, error => {
    if (isReplaced(error)) all.delete(id);
    else mine.error = error instanceof Error ? error.message : String(error);
    return {};
  });
}

/** How much each choice for these places would change the damage of the build. They are worked out one after the other in the given
 *  order, since a long list takes a second or two. */
export function useGains(build: Build | null, places: Ranking[]) {
  const [, tell] = useReducer((n: number) => n + 1, 0), ids = places.map(idOf).join(), me = useId();
  useEffect(() => {
    let wanted = true;
    void (async () => {
      if (build) for (const place of places) {
        const done = () => { const there = known(build, place); return there?.gains || there?.error; };
        if (done()) continue;
        // Another list may have asked for it first and then dropped it.
        while (wanted && !done()) await ask(build, place, me);
        if (!wanted) return;
        tell();
      }
    })();
    return () => { wanted = false; };
    // `ids` says when the places are other ones.
  }, [build, ids, me]);
  /** The rankings of all places that make up one list. Undefined until the first ones are there. After a change of the build they are the
   *  old ones for a moment. They never come from two states of the build, or the order would not fit the numbers. `key` names the list. */
  function all(key: string, list: Ranking[]): {gains: Gains[]; old: boolean} | undefined {
    if (!build) return undefined;
    const found = list.map(place => known(build, place)?.gains), name = `${build.id} ${key}`;
    if (found.every(g => g !== undefined)) {
      latest.set(name, found);
      return {gains: found, old: false};
    }
    const last = latest.get(name);
    return last && {gains: last, old: true};
  }
  return {
    all,
    /** The same for a list from one place. */
    of: (place: Ranking): Gains | undefined => all(idOf(place), [place])?.gains[0],
    error: (place: Ranking): string | undefined => build ? known(build, place)?.error : undefined,
    again(place: Ranking) {
      if (!build) return;
      asked.get(build)?.delete(idOf(place));
      tell();
      void ask(build, place, me).then(tell);
    },
  };
}

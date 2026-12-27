import {useEffect, useReducer} from 'react';
import {isReplaced, rank} from '../engine/client';
import type {Build, Place} from '../engine/types';

type Gains = Record<string, number>;
type Asked = {answer: Promise<Gains>; gains?: Gains; error?: string};

// Builds are never changed in place, so a ranking stays right for as long as its build is around.
const asked = new WeakMap<Build, Map<string, Asked>>();
/** The last ranking of each place, to show until the one for a changed build is there. */
const latest = new Map<string, Gains>();
const idOf = (place: Place) => JSON.stringify(place), known = (build: Build, place: Place) => asked.get(build)?.get(idOf(place));

function ask(build: Build, place: Place): Promise<unknown> {
  const all = asked.get(build) ?? new Map<string, Asked>(), id = idOf(place), there = all.get(id);
  asked.set(build, all);
  if (there) return there.answer;
  const mine: Asked = {answer: rank(build, place)};
  all.set(id, mine);
  return mine.answer = mine.answer.then(gains => {
    latest.set(`${build.id} ${id}`, gains);
    return mine.gains = gains;
  }, error => {
    if (isReplaced(error)) all.delete(id);
    else mine.error = error instanceof Error ? error.message : String(error);
    return {};
  });
}

/** How much each choice for these places would change the damage of the build. They are worked out one after the other in the given
 *  order, since a long list takes a second or two. */
export function useGains(build: Build | null, places: Place[]) {
  const [, tell] = useReducer((n: number) => n + 1, 0), ids = JSON.stringify(places);
  useEffect(() => {
    let wanted = true;
    void (async () => {
      if (build) for (const place of JSON.parse(ids) as Place[]) {
        const there = known(build, place);
        if (there?.gains || there?.error) continue;
        await ask(build, place);
        if (!wanted) return;
        tell();
      }
    })();
    return () => { wanted = false; };
  }, [build, ids]);
  return {
    /** Undefined until the first ranking is there. After a change of the build it is the old one for a moment. */
    of: (place: Place): Gains | undefined => build ? known(build, place)?.gains ?? latest.get(`${build.id} ${idOf(place)}`) : undefined,
    error: (place: Place): string | undefined => build ? known(build, place)?.error : undefined,
    again(place: Place) {
      if (!build) return;
      asked.get(build)?.delete(idOf(place));
      tell();
      void ask(build, place).then(tell);
    },
  };
}

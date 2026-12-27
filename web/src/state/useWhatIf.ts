import {useEffect, useRef, useState} from 'react';
import {evaluate} from '../engine/client';
import type {Build, Evaluation} from '../engine/types';
import {edited} from './build';

type Answers = Partial<Record<string, Evaluation | null>>;

/** What the engine says about changes to a build, by name. Null if it cannot work one out.
 *  `about` names the question: with a new one the old answers go, with a changed build they stay until the new ones are here. */
export function useWhatIf(build: Build, about: string, changes: Record<string, (build: Build) => void>): Answers {
  const [known, setKnown] = useState<{about: string; answers: Answers}>({about: '', answers: {}}), latest = useRef(changes);
  latest.current = changes;
  useEffect(() => {
    let wanted = true;
    void (async () => {
      const answers: Answers = {};
      // One after the other, so that a change by the player gets its turn in between.
      for (const [name, change] of Object.entries(latest.current)) {
        answers[name] = await evaluate(edited(build, change)).catch(() => null);
        if (!wanted) return;
      }
      setKnown({about, answers});
    })();
    return () => { wanted = false; };
  }, [build, about]);
  return known.about === about ? known.answers : {};
}

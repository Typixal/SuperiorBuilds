import {useEffect, useState} from 'react';
import type {Build, Evaluation} from '../engine/types';
import {answer, edited} from './build';

// Someone who moves over many tiles only asks about the one where they stop.
const WAIT = 60;
const known = new WeakMap<Build, Map<string, Evaluation>>();

/** What the engine says about a build, and about the same build with one change, which `id` names. Without an `id` there is no change. Undefined until it is worked out. */
export function useCompare(build: Build, id: string, change: (build: Build) => void): {was?: Evaluation; now?: Evaluation} {
  const [, tell] = useState({}), all = known.get(build) ?? new Map<string, Evaluation>();
  known.set(build, all);
  useEffect(() => {
    let wanted = true;
    const find = async (name: string, of: () => Build) => {
      if (all.has(name)) return;
      // A failure needs no message here: the change in DPS is there already, and trying the item says what is wrong.
      const found = await answer(of()).catch(() => null);
      if (!found) return;
      all.set(name, found);
      if (wanted) tell({});
    };
    void find('', () => build);
    const timer = setTimeout(() => { if (id) void find(id, () => edited(build, change)); }, WAIT);
    return () => { wanted = false; clearTimeout(timer); };
    // `change` is what `id` names.
  }, [build, id]);
  return {was: all.get(''), now: all.get(id)};
}

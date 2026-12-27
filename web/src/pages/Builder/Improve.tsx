import {useRef} from 'react';
import {Link} from 'react-router';
import {lists, useList} from '../../data/useList';
import type {Build, Catalog} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useGains} from '../../state/useGains';
import {Gain} from '../../ui/Gain';
import {Sprite} from '../../ui/Sprite';
import {choicesFor, materialOf, placesOf, swapsFor, type Choice} from './choices';
import css from './ResultBar.module.css';
import {slotsOf, type Slot} from './slots';

const SHOWN = 3, COUNTS = 0.5;

/** The best swaps for every place of a build, by its key. The places in `first` are worked out before the others. */
export function useSwaps(build: Build | null, catalog: Catalog | undefined, first?: Slot) {
  const slots = build ? slotsOf(build) : [], material = build ? materialOf(build) : '';
  const order = [...slots.filter(s => s.key === first?.key), ...slots.filter(s => s.key !== first?.key)];
  const gains = useGains(catalog ? build : null, order.flatMap(slot => placesOf(slot, material)));
  const kept = useRef(new Map<string, {from: unknown[]; list: Choice[]}>()), swaps = new Map<string, Choice[]>(), failed = new Map<string, () => void>();
  for (const slot of slots) {
    const places = placesOf(slot, material), found = places.map(gains.of), broken = places.filter(gains.error);
    if (broken.length) failed.set(slot.key, () => broken.forEach(gains.again));
    if (!build || !catalog || !found.every(Boolean)) continue;
    // Sorting a thousand items again for each place would be felt, and most rankings are the same as before.
    const from = [build, catalog, ...found], last = kept.current.get(slot.key);
    const list = last && from.every((x, n) => x === last.from[n]) ? last.list : swapsFor(build, slot, choicesFor(catalog, build, slot, material, found));
    kept.current.set(slot.key, {from, list});
    swaps.set(slot.key, list);
  }
  return {slots, swaps, failed};
}

/** The one swap that helps the most in a place, if any does. */
export const bestOf = (swaps?: Choice[]) => swaps?.[0] && !swaps[0].doubt && swaps[0].gain! >= COUNTS ? swaps[0] : undefined;

/** The three places where a swap adds the most damage. */
export function Improve() {
  const {build} = useBuild(), {list: catalog} = useList(lists.catalog), {slots, swaps, failed} = useSwaps(build, catalog);
  const found = slots.flatMap(slot => { const best = bestOf(swaps.get(slot.key)); return best ? [{slot, best}] : []; }).sort((a, b) => b.best.gain! - a.best.gain!);
  // The same ring may be the best one for both hands.
  const top = found.filter(({best}, n) => found.findIndex(f => f.best.id === best.id) === n).slice(0, SHOWN);
  const waiting = !catalog || slots.some(s => !swaps.has(s.key) && !failed.has(s.key));
  if (!top.length || (waiting && top.length < SHOWN)) return <p className={css.wait} role="status">{waiting ? 'Trying every item on your build' : failed.size ? 'The engine could not work this out.' : 'No single swap adds damage.'}</p>;
  return (
    <ul className={css.better}>
      {top.map(({slot, best}) => (
        <li key={slot.key}><Link to={`/build/gear?slot=${slot.key}`} state={{open: true}} preventScrollReset><Sprite icon={best.icon} name={best.name} size={30} bare /><span><span>{slot.label}</span> {best.name}</span><Gain value={best.gain!} /></Link></li>
      ))}
    </ul>
  );
}

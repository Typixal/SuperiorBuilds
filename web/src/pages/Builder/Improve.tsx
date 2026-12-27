import {useRef} from 'react';
import {Link} from 'react-router';
import {lists, useList} from '../../data/useList';
import type {Build, Catalog} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useGains} from '../../state/useGains';
import {Gain} from '../../ui/Gain';
import {Sprite} from '../../ui/Sprite';
import {adds, choicesFor, placesOf, shapeChoices, shapeRanking, swapsFor, type Choice} from './choices';
import css from './Improve.module.css';
import {inHand, slotsOf, type Slot} from './slots';

const SHOWN = 3;

/** The swaps for every place of a build, by its key, best first. The places in `first` are worked out before the others.
 *  Those in `old` are for the build before its last change, until the new ones are there. */
export function useSwaps(build: Build | null, catalog: Catalog | undefined, first?: Slot) {
  const slots = build ? slotsOf(build) : [], of = (slot: Slot) => [...placesOf(build!, slot), ...(catalog && inHand(slot) ? [shapeRanking(catalog, slot.on)] : [])];
  const order = [...slots.filter(s => s.key === first?.key), ...slots.filter(s => s.key !== first?.key)];
  const gains = useGains(catalog ? build : null, order.flatMap(of));
  const kept = useRef(new Map<string, {from: unknown[]; list: Choice[]}>()), swaps = new Map<string, Choice[]>(), old = new Set<string>(), failed = new Map<string, () => void>();
  for (const slot of slots) {
    const places = of(slot), found = gains.all(slot.key, places), broken = places.filter(gains.error);
    if (broken.length) failed.set(slot.key, () => broken.forEach(gains.again));
    if (!build || !catalog || !found) continue;
    if (found.old) old.add(slot.key);
    // Sorting a thousand items again for each place would be felt, and most rankings are the same as before.
    const from = [build, catalog, ...found.gains], last = kept.current.get(slot.key);
    const list = last && from.every((x, n) => x === last.from[n]) ? last.list : swapsFor([...choicesFor(catalog, build, slot, found.gains[0]), ...shapeChoices(catalog, build, slot, found.gains[1])]);
    kept.current.set(slot.key, {from, list});
    swaps.set(slot.key, list);
  }
  return {slots, swaps, old, failed};
}

/** The way to a place, with the side open where the swap is. */
const wayTo = (slot: Slot, best: Choice) => `/build/gear?slot=${slot.key}${inHand(slot) ? `&make=${best.parts ? 'shape' : 'ready'}` : ''}`;

/** The one swap that helps the most in a place, if any does. */
export const bestOf = (swaps?: Choice[]) => swaps?.[0] && !swaps[0].doubt && adds(swaps[0].gain) ? swaps[0] : undefined;

/** The three places where a swap adds the most damage. */
export function Improve({onGo}: {/** After a press on one of them. */ onGo?: () => void}) {
  const {build} = useBuild(), {list: catalog} = useList(lists.catalog), {slots, swaps, old, failed} = useSwaps(build, catalog);
  const found = slots.flatMap(slot => { const best = bestOf(swaps.get(slot.key)); return best ? [{slot, best}] : []; }).sort((a, b) => b.best.gain! - a.best.gain!);
  // The same ring may be the best one for both hands.
  const top = found.filter(({best}, n) => found.findIndex(f => f.best.id === best.id) === n).slice(0, SHOWN);
  const waiting = !catalog || slots.some(s => !swaps.has(s.key) && !failed.has(s.key));
  if (!top.length || (waiting && top.length < SHOWN)) return <p className={css.wait} role="status">{waiting ? 'Trying every item on your build' : failed.size ? 'The engine could not work this out.' : 'No single swap adds damage.'}</p>;
  return (
    <ul className={css.better}>
      {top.map(({slot, best}) => (
        <li key={slot.key}><Link to={wayTo(slot, best)} state={{open: true}} preventScrollReset onClick={onGo}><Sprite icon={best.icon} name={best.name} size={32} bare /><span><span>{slot.label}</span> {best.name}</span><span className={old.has(slot.key) ? css.old : undefined}><Gain value={best.gain!} /></span></Link></li>
      ))}
    </ul>
  );
}

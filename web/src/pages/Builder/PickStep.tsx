// What the steps for spells and passives share: the list at the left, and what to add at the right.
import {useMemo, useRef, useState, type ReactNode} from 'react';
import type {Doubt} from '../../data/gear';
import type {Catalog} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useGains} from '../../state/useGains';
import {Button} from '../../ui/Button';
import {Sheet} from '../../ui/Sheet';
import {Sprite} from '../../ui/Sprite';
import {useNarrow} from '../../ui/useNarrow';
import {swapsFor, type Choice} from './choices';
import css from './PickStep.module.css';
import {pickChoices, PICKS, type PickKind} from './picks';
import {ResultBar} from './ResultBar';
import {useFrame} from './shared';
import {Swaps, SwapsNote} from './Swaps';

/** The spells or the passives of the open build, and what can be done with them. */
export function usePicks(of: PickKind) {
  const {build: kept, trial, keep, drop, tryIt} = useBuild(), {build, catalog} = useFrame(), {place} = PICKS[of], add = `${of} add `, off = `${of} off `;
  const tried = trial?.key?.startsWith(add) ? trial.key.slice(add.length) : undefined, gone = trial?.key?.startsWith(off) ? Number(trial.key.slice(off.length)) : undefined;
  // Something added or removed on trial is compared with the build without it. Anything else on trial counts as part of the build.
  const base = tried === undefined && gone === undefined ? build : kept!;
  const gains = useGains(catalog ? base : null, [place]), found = gains.all(of, [place]), ranked = found?.gains[0];
  const list = useMemo(() => catalog && ranked && swapsFor(pickChoices(of, catalog, base, ranked)), [of, catalog, base, ranked]);
  return {
    base, tried, gone, list, old: found?.old ?? false, retry: gains.error(place) !== undefined ? () => gains.again(place) : undefined,
    attempt(choice: Choice) {
      if (tried === choice.id) return drop();
      if (tried === undefined) keep();
      tryIt(choice.put, choice.name, {key: add + choice.id});
    },
    /** Takes the one with this number away on trial. */
    remove(n: number, name: string) {
      if (gone === n) return drop();
      keep();
      const at = gone !== undefined && n > gone ? n - 1 : n;
      tryIt(b => { b[of].splice(at, 1); }, `${name} removed`, {key: off + at});
    },
  };
}
type Picks = ReturnType<typeof usePicks>;

export const PickList = ({of, children}: {of: PickKind; children: ReactNode}) => <ul aria-label={`Your ${of}`} className={css.list}>{children}</ul>;

type CardProps = {
  name: string; icon: number | null; text: string;
  /** Such as the level and the mana. */
  facts: ReactNode;
  /** What it does for the damage. */
  end: ReactNode;
  note?: Pick<Doubt, 'title'>;
  /** `new` was added on trial, and `gone` was removed on trial. */
  state?: 'new' | 'gone';
  onRemove: () => void;
  children?: ReactNode;
};
/** One of the spells or passives in the build. */
export function PickCard({name, icon, text, facts, end, note, state, onRemove, children}: CardProps) {
  const {keep, drop} = useBuild(), card = useRef<HTMLLIElement>(null), named = <span className="sr"> {name}</span>;
  function stay() {
    keep();
    // The button that was pressed goes away.
    setTimeout(() => card.current?.querySelector<HTMLElement>('[data-remove]')?.focus());
  }
  return (
    <li ref={card} className={state ? `${css.card} ${css[state]}` : css.card}>
      <span className={css.pic}><Sprite icon={icon} name={name} size={64} bare /></span>
      <div className={css.about}>
        <div className={css.name}><h3>{name}</h3>{state === 'new' && <span>On trial</span>}</div>
        {text && <p>{text}</p>}
        <div className={css.facts}>{facts}</div>
        {note && <p className={css.warn}>{note.title}</p>}
        {children}
      </div>
      <div className={css.end}>
        {end}
        {state === 'new' ? <div className={css.acts}><button type="button" className={css.keep} onClick={stay}>Keep{named}</button><button type="button" onClick={drop}>Undo{named}</button></div>
          : <button type="button" data-remove="" onClick={onRemove}>{state === 'gone' ? 'Put back' : 'Remove'}{named}</button>}
      </div>
    </li>
  );
}
export const Amount = ({children}: {children: ReactNode}) => <span className={css.amount}><b className="wide">{children}</b> <span>DPS</span></span>;
export const NoAmount = ({children}: {children: ReactNode}) => <span className={css.none}>{children}</span>;
export const Fact = ({name, children}: {name?: string; children: ReactNode}) => <span>{name && <span>{name}</span>} {children}</span>;

/** What to add, best first. On phones it is a button above the list that opens a sheet. */
export function useAdding(of: PickKind, title: string, catalog: Catalog | undefined, {base, tried, list, old, retry, attempt}: Picks): {button: ReactNode; side: ReactNode} {
  const narrow = useNarrow(), [open, setOpen] = useState(false), {one} = PICKS[of];
  const note = <SwapsNote list={list} all={catalog?.[of].length} browse={`/build/${of}/browse`} />;
  const tiles = catalog && <Swaps list={list} old={old} retry={retry} base={base} place={of} tried={tried} onTry={attempt} small={narrow} one={one} />;
  return {
    button: narrow && <Button wide onClick={() => setOpen(true)}>Add a {one}</Button>,
    side: narrow ? open && <Sheet title={title} sub={note} onClose={() => setOpen(false)} foot={<ResultBar />}>{tiles}</Sheet> : <><div className={css.title}><h3>{title}</h3>{note}</div>{tiles}</>,
  };
}

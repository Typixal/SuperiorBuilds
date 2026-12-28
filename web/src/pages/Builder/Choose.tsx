import {useEffect, useRef, useState, type KeyboardEvent} from 'react';
import {pick} from '../../engine/logic.js';
import type {Build, Place} from '../../engine/types';
import {useGains} from '../../state/useGains';
import {Button} from '../../ui/Button';
import {Dialog} from '../../ui/Dialog';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Row} from '../../ui/Row';
import {Select} from '../../ui/Select';
import {Sprite} from '../../ui/Sprite';
import css from './Choose.module.css';
import {plain} from './slots';

export type Option = {id: string; name: string; text: string; icon?: number | null; /** What it does at each rarity it comes in. */ texts?: Record<string, string>};
type Props = {
  title: string;
  options: Option[];
  /** Ranks the options by the damage they add, and leaves out what does not fit. */
  rank?: {build: Build; place: Place};
  /** For things that come in several rarities. */
  rarity?: {all: string[]; value: string; onChange: (value: string) => void};
  /** Keeps the given order while nothing is searched. Otherwise they stand by gain or by name. */
  asGiven?: boolean;
  /** What the search looks at. */
  find?: string;
  onPick: (id: string) => void;
  onClose: () => void;
};

const STEP = 40;

/** A window with a long list to choose one thing from, the most damage first. The arrow keys lead from the search into the list, and Enter takes the first. */
export function Choose({title, options, rank, rarity, asGiven = false, find = 'Name, stat or effect', onPick, onClose}: Props) {
  const [text, setText] = useState(''), [shown, setShown] = useState(STEP), [fitting, setFitting] = useState(true), [sort, setSort] = useState('dps'), box = useRef<HTMLDivElement>(null);
  const places = rank ? [{...rank.place, ...(rarity && {rarity: rarity.value})}] : [], ranked = useGains(rank?.build ?? null, places);
  const gains = places[0] && ranked.of(places[0]), error = places[0] && ranked.error(places[0]), waiting = !!rank && !gains && !error;
  const all: Option[] = asGiven && !text.trim() ? options : pick(options.filter(o => (!gains || !fitting || o.id in gains) && (!rarity || !o.texts || o.texts[rarity.value])).map(o => rarity && o.texts ? {...o, text: o.texts[rarity.value]!} : o), {text, gains: gains as never, sort});
  // The window opens with the focus on its first button. Type at once instead, but not on phones, where the keyboard would cover the list.
  useEffect(() => { if (matchMedia('(hover: hover)').matches) box.current!.querySelector<HTMLElement>('input[type=search]')!.focus(); }, []);
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    const {key, target} = event, rows = [...box.current!.querySelectorAll<HTMLElement>('li > button')], search = box.current!.querySelector<HTMLElement>('input[type=search]'), at = rows.indexOf(target as HTMLElement);
    if (target === search && key === 'Enter' && all[0] && !waiting) {
      event.preventDefault();
      return onPick(all[0].id);
    }
    if ((key !== 'ArrowDown' && key !== 'ArrowUp') || (at < 0 && target !== search)) return;
    event.preventDefault();
    if (key === 'ArrowDown') rows[at + 1]?.focus();
    else (at > 0 ? rows[at - 1] : search)?.focus();
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <div ref={box} onKeyDown={keys}>
      <div className={css.find}>
        <Field search label={find} placeholder={find} value={text} onChange={value => { setText(value); setShown(STEP); }} />
        {rarity && <Select label="Rarity" value={rarity.value} onChange={rarity.onChange} options={rarity.all.map(value => ({value, name: plain(value)}))} />}
        {rank && <Select label="Order" value={sort} onChange={setSort} options={[{value: 'dps', name: 'Most DPS first'}, {value: 'name', name: 'By name'}]} />}
        {rank && <label className={css.fits}><input type="checkbox" checked={fitting} onChange={event => { setFitting(event.target.checked); setShown(STEP); }} />Only what fits</label>}
      </div>
      {error && <Failed error="The engine could not rank these." retry={() => ranked.again(places[0]!)} />}
      <p role="status" className={css.count}>{waiting ? 'Trying every one on your build' : `${num(all.length)} found${gains ? '. The numbers are changes in DPS.' : ''}`}</p>
      {!waiting && <ul className={css.list}>{all.slice(0, shown).map(o => <li key={o.id}><Row selected={false} onClick={() => onPick(o.id)} title={o.name} sub={o.text} start={o.icon !== undefined && <Sprite icon={o.icon} name={o.name} size={40} />} end={gains && (o.id in gains ? <Gain value={gains[o.id]!} /> : <span className={css.none}>Does not fit</span>)} /></li>)}</ul>}
      {!waiting && !all.length && <Empty text="Nothing here fits that."><Button onClick={() => setText('')}>Clear the search</Button></Empty>}
      {!waiting && all.length > shown && <Button wide onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, all.length - shown)} more</Button>}
      </div>
    </Dialog>
  );
}

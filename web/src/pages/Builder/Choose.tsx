import {useState} from 'react';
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
  onPick: (id: string) => void;
  onClose: () => void;
};

const STEP = 40;

/** A window with a long list to choose one thing from, the most damage first. */
export function Choose({title, options, rank, rarity, onPick, onClose}: Props) {
  const [text, setText] = useState(''), [shown, setShown] = useState(STEP);
  const places = rank ? [{...rank.place, ...(rarity && {rarity: rarity.value})}] : [], ranked = useGains(rank?.build ?? null, places);
  const gains = places[0] && ranked.of(places[0]), error = places[0] && ranked.error(places[0]), waiting = !!rank && !gains && !error;
  const all: Option[] = pick(options.filter(o => (!gains || o.id in gains) && (!rarity || !o.texts || o.texts[rarity.value])).map(o => rarity && o.texts ? {...o, text: o.texts[rarity.value]!} : o), {text, gains: gains as never, sort: 'dps'});
  return (
    <Dialog title={title} onClose={onClose}>
      <div className={css.find}>
        <Field search label="Name, stat or effect" placeholder="Name, stat or effect" value={text} onChange={value => { setText(value); setShown(STEP); }} autoFocus />
        {rarity && <Select label="Rarity" value={rarity.value} onChange={rarity.onChange} options={rarity.all.map(value => ({value, name: plain(value)}))} />}
      </div>
      {error && <Failed error="The engine could not rank these." retry={() => ranked.again(places[0]!)} />}
      <p role="status" className={css.count}>{waiting ? 'Trying every one on your build' : `${num(all.length)} found${gains ? '. The numbers are changes in DPS.' : ''}`}</p>
      {!waiting && <div className={css.list}>{all.slice(0, shown).map(o => <Row key={o.id} selected={false} onClick={() => onPick(o.id)} title={o.name} sub={o.text} start={o.icon !== undefined && <Sprite icon={o.icon} name={o.name} size={40} />} end={gains && o.id in gains && <Gain value={gains[o.id]!} />} />)}</div>}
      {!waiting && !all.length && <Empty text="Nothing here fits that."><Button onClick={() => setText('')}>Clear the search</Button></Empty>}
      {!waiting && all.length > shown && <Button wide onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, all.length - shown)} more</Button>}
    </Dialog>
  );
}

import {useEffect, useId, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {useLocation} from 'react-router';
import {flipElixir, flipPet, OPS, petsOf, readBonus, writeBonus} from '../../data/extras';
import type {Build, Catalog, Op} from '../../engine/types';
import {edited, useBuild} from '../../state/build';
import {useGains, type Ranking} from '../../state/useGains';
import {Button} from '../../ui/Button';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {Panel} from '../../ui/Panel';
import {Row} from '../../ui/Row';
import {Select} from '../../ui/Select';
import {Sprite} from '../../ui/Sprite';
import {DiscordText} from './DiscordText';
import {Late} from './Layout';
import css from './More.module.css';

/** What Advanced adds below the review: notes, stats typed in by hand, elixirs and pets. */
export function More({build, catalog}: {build: Build; catalog: Catalog}) {
  const pets = petsOf(build), elixirs = useWorth(build, 'elixirs', catalog.elixirs.map(e => e.id), build.elixirs, flipElixir);
  // One after the other, since both take the same worker.
  const creatures = useWorth(build, 'pets', catalog.pets.map(p => p.name), pets, flipPet);
  return (
    <>
      <Late>
        <div className={css.halves}>
          <Extra build={build} known={catalog.attributes} />
          <div className={css.stack}>
            <Notes key={build.id} build={build} />
            <Share build={build} />
          </div>
        </div>
      </Late>
      <Late>
        <Place id="elixirs" ready={!!elixirs.order}>
          <Panel tight title="All elixirs">
            <p className={css.about}>Each one counts for the share of the time that its cooldown allows. The numbers are what it adds to this build, in DPS.</p>
            <Toggles key={build.id} {...elixirs} flip={flipElixir} of={catalog.elixirs.map(({id, name, icon}) => ({id, name, icon}))} />
          </Panel>
        </Place>
      </Late>
      <Late>
        <Place id="pets" ready={!!creatures.order}>
          <Panel tight title="Pets">
            <p className={css.about}>Each pet takes Spirit and attacks about once a second. The numbers are what it adds to this build, in DPS.</p>
            <Toggles key={build.id} {...creatures} flip={flipPet} of={catalog.pets.map(({name, damage, spirit}) => ({id: name, name, note: `${damage} damage, ${spirit} Spirit`}))} />
          </Panel>
        </Place>
      </Late>
    </>
  );
}

/** Something the address can lead to, such as `/build/review#pets`. */
function Place({id, ready, children}: {id: string; ready: boolean; children: ReactNode}) {
  const {hash, key} = useLocation(), box = useRef<HTMLDivElement>(null), wanted = hash === `#${id}`;
  useEffect(() => {
    if (!wanted) return;
    box.current!.focus({preventScroll: true});
    box.current!.scrollIntoView({block: 'start'});
    // Its list has its height only once it is ranked.
  }, [wanted, key, ready]);
  return <div ref={box} id={id} tabIndex={-1} className={css.place}>{children}</div>;
}

type Worth = {
  /** Which of them the build has. */
  taken: string[];
  /** What each adds to the build, or would add. */
  worth: (id: string) => number | undefined;
  /** All of them, best first, with those that the build had at the start before the others. Undefined until they are ranked. */
  order?: string[];
  /** Set if the engine could not rank them. */
  retry?: () => void;
};
/** What each of a few things adds to a build. All of them can be there or not. */
function useWorth(build: Build, name: string, ids: string[], taken: string[], flip: (b: Build, id: string) => void): Worth {
  // Whether one was put in or taken out is part of its key. The numbers of the build before the last change stay right that way.
  const ranking: Ranking = {id: name, builds: now => Object.fromEntries(ids.map(id => {
    const next = edited(now, b => flip(b, id)), added = JSON.stringify(next).length > JSON.stringify(now).length;
    return [`${added ? '+' : '-'}${id}`, next];
  }))};
  const ranked = useGains(build, [ranking]), gains = ranked.of(ranking), error = ranked.error(ranking), order = useRef<{of: string; ids: string[]} | null>(null);
  const worth = (id: string) => gains && (gains[`+${id}`] ?? -gains[`-${id}`]!);
  // The order stays while the player tries them, so that nothing moves away under the pointer.
  if (order.current?.of !== build.id) order.current = null;
  if (gains && !order.current) order.current = {of: build.id, ids: [...ids].sort((a, b) => +taken.includes(b) - +taken.includes(a) || Math.round(worth(b)!) - Math.round(worth(a)!) || a.localeCompare(b))};
  return {taken, worth, order: order.current?.ids ?? (error ? ids : undefined), retry: error ? () => ranked.again(ranking) : undefined};
}

const FIRST = 12;
type Thing = {id: string; name: string; note?: string; icon?: number | null};
function Toggles({of, order, taken, worth, retry, flip}: Worth & {of: Thing[]; flip: (b: Build, id: string) => void}) {
  const {change} = useBuild(), [all, setAll] = useState(false), list = useRef<HTMLDivElement>(null);
  useEffect(() => { if (all) list.current!.querySelectorAll<HTMLElement>('button')[FIRST]?.focus(); }, [all]);
  if (!order) return <p role="status" className={css.about}>Trying every one on your build</p>;
  return (
    <>
      {retry && <Failed error="The engine could not work out what these add." retry={retry} />}
      <div ref={list} className={css.toggles}>
        {order.slice(0, all ? undefined : FIRST).map(id => {
          const {name, note, icon} = of.find(one => one.id === id)!, on = taken.includes(id), adds = worth(id);
          return <Row key={id} selected={on} onClick={() => change(b => flip(b, id))} title={name} sub={!on ? note : note ? `${note}, in your build` : 'In your build'} start={icon !== undefined && <Sprite icon={icon} name={name} size={40} />}
            end={<span className={css.end}>{adds !== undefined && <Gain value={adds} />}{on && <Icon name="check" size={18} />}</span>} />;
        })}
      </div>
      {!all && order.length > FIRST && <div className={css.all}><Button kind="quiet" onClick={() => setAll(true)}>Show all {order.length}</Button></div>}
    </>
  );
}

/** Stats typed in by hand. */
function Extra({build, known}: {build: Build; known: string[]}) {
  const {change} = useBuild(), [stat, setStat] = useState(''), [op, setOp] = useState<Op>('%'), [number, setNumber] = useState(''), [error, setError] = useState<string | null>(null);
  const names = useId(), form = useRef<HTMLFormElement>(null), focus = () => form.current!.querySelector('input')!.focus();
  function add(event: FormEvent) {
    event.preventDefault();
    const {bonus, error = null} = readBonus(known, stat, op, number);
    setError(error);
    if (!bonus) return;
    change(b => { b.extra.push(bonus); });
    setStat('');
    setNumber('');
    focus();
  }
  return (
    <Panel tight title="Extra stats">
      <p className={css.about}>For anything the site does not know, such as buffs from food or friends.</p>
      {build.extra.length > 0 && (
        <ul className={css.extra}>
          {build.extra.map((bonus, n) => (
            <li key={n}>
              <span><b>{writeBonus(bonus)}</b>{!known.includes(bonus.attr) && <span>Not in the list of stats, so it may count for nothing.</span>}</span>
              <button type="button" aria-label={`Remove ${writeBonus(bonus)}`} onClick={() => { change(b => { b.extra.splice(n, 1); }); focus(); }}><Icon name="close" size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      <form ref={form} className={css.form} onSubmit={add}>
        <Field named label="Stat" list={names} placeholder="Such as Attack damage" value={stat} onChange={setStat} />
        <datalist id={names}>{known.map(name => <option key={name} value={name} />)}</datalist>
        <div className={css.pair}>
          <Select named label="How it counts" value={op} onChange={value => setOp(value as Op)} options={OPS.map(([value, name]) => ({value, name}))} />
          <Field named label="Number" inputMode="decimal" value={number} onChange={setNumber} />
        </div>
        {error && <p role="alert" className={css.error}>{error}</p>}
        <Button type="submit" wide>Add stat</Button>
      </form>
    </Panel>
  );
}

function Notes({build}: {build: Build}) {
  const {adjust, saveNow} = useBuild(), [text, setText] = useState(build.notes), draft = useRef(text);
  const write = (value: string) => { draft.current = value; setText(value); };
  // What is on trial stays on trial, since a note has nothing to do with it.
  const store = () => adjust(b => { if (b.id === build.id) b.notes = draft.current; });
  // Undo changes them too.
  useEffect(() => write(build.notes), [build.notes]);
  const last = useRef({store, saveNow, notes: build.notes});
  last.current = {store, saveNow, notes: build.notes};
  useEffect(() => {
    // Leaving the page in any way keeps what was typed, although the field did not lose the focus.
    const leave = () => {
      if (draft.current === last.current.notes) return;
      last.current.store();
      last.current.saveNow();
    };
    const hide = () => { if (document.hidden) leave(); };
    addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hide);
    return () => {
      removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hide);
      if (draft.current !== last.current.notes) last.current.store();
    };
  }, []);
  return (
    <Panel tight title="Notes">
      <p className={css.about}>They go with the build when you share it.</p>
      <textarea aria-label="Notes" rows={6} className={css.notes} placeholder="How to play it, what to get first" value={text} onChange={event => write(event.target.value)} onBlur={store} />
    </Panel>
  );
}

function Share({build}: {build: Build}) {
  const [reading, setReading] = useState(false);
  return (
    <Panel tight title="Compare and share">
      <div className={css.links}>
        <Button wide to="/compare">Compare with another build</Button>
        <Button wide onClick={() => setReading(true)}>Read the Discord text</Button>
        <Button wide to="/my-builds">Your builds and backups</Button>
      </div>
      {reading && <DiscordText build={build} onClose={() => setReading(false)} />}
    </Panel>
  );
}

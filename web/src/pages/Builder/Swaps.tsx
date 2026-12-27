import {useMemo, useRef, useState, type KeyboardEvent, type MouseEvent} from 'react';
import {Link} from 'react-router';
import type {Build} from '../../engine/types';
import {useCompare} from '../../state/useCompare';
import {Button} from '../../ui/Button';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {adds, factsOf, type Choice} from './choices';
import {findIn} from './gearViews';
import {lifeOf} from './shared';
import css from './Swaps.module.css';

/** As many as are worth a look. The item browser has the others. */
const MOST = 36;

export type SwapsProps = {
  /** What else could be there, best first. Undefined until it is worked out. */
  list?: Choice[];
  /** The numbers are for the build before its last change. */
  old: boolean;
  /** Set if the engine could not rank them. */
  retry?: () => void;
  /** The build that the changes in DPS compare with. */
  base: Build;
  /** The place, for the names of what is asked. */
  place: string;
  /** The id of the choice that is on trial here. */
  tried?: string;
  onTry: (choice: Choice) => void;
  /** In a sheet: smaller tiles, and no search. The item browser has one. */
  small?: boolean;
  /** What they are. An item takes the place of another; the others are added to a list. */
  one?: 'item' | 'spell' | 'passive';
};

/** Says how many there are, with the way to all of them. */
export const SwapsNote = ({list, all = list?.length, browse}: {list?: Choice[]; /** How many the item browser has, if that is more. */ all?: number; browse: string}) => (
  <span className={css.note} title="Damage per second: average damage over one minute of steady fighting.">
    <span>{list ? list.length > 0 && `Best ${Math.min(MOST, list.length)}, by change in DPS. ` : 'By change in DPS. '}</span><Link to={browse}>Browse all{all !== undefined && ` ${num(all)}`}</Link>
  </span>
);

/** What fits a place as tiles with the change in DPS, and a box below that tells all about one of them. */
export function Swaps({list, old, retry, base, place, tried, onTry, small = false, one = 'item'}: SwapsProps) {
  const [text, setText] = useState(''), [gaining, setGaining] = useState(false), [picked, setPicked] = useState<string | null>(null);
  const grid = useRef<HTMLDivElement>(null), before = useRef<string | null>(null);
  const found = useMemo(() => list && findIn(list, text, gaining), [list, text, gaining]), tiles = found?.slice(0, MOST) ?? [];
  const best = list?.[0] && adds(list[0].gain) && !list[0].doubt ? list[0].id : null;
  const find = (id?: string | null) => id ? list?.find(c => c.id === id) : undefined, shown = find(picked) ?? find(tried) ?? tiles[0] ?? list?.[0];
  const stop = tiles.some(c => c === shown) ? shown : tiles[0];

  function press(choice: Choice, event: MouseEvent) {
    // Without a pointer that can hover, the first tap stands in for it. The keyboard has shown it already.
    const looks = event.detail > 0 && matchMedia('(hover: none)').matches && before.current !== choice.id;
    setPicked(choice.id);
    if (!looks) onTry(choice);
  }
  function move(event: KeyboardEvent) {
    const all = [...grid.current!.children] as HTMLElement[], at = all.indexOf(document.activeElement as HTMLElement), wide = all.filter(e => e.offsetTop === all[0]!.offsetTop).length;
    const to = {ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + wide, ArrowUp: at - wide, Home: 0, End: all.length - 1}[event.key];
    if (to === undefined || at < 0) return;
    event.preventDefault();
    all[to]?.focus();
  }
  const clear = () => { setText(''); setGaining(false); };

  if (!list) return retry ? <Failed error={`The engine could not rank these ${one}s.`} retry={retry} /> : <p role="status" className={css.busy}>{one === 'item' ? 'Trying every item in this slot' : `Trying every ${one} on your build`}</p>;
  if (!list.length) return <p className={css.none}>{one === 'item' ? 'Nothing else fits this slot.' : 'There is nothing more to add.'}</p>;
  return (
    <>
      {!small && (
        <div className={css.find}>
          <Field search label="Name or effect" placeholder="Name or effect" value={text} onChange={setText} />
          <button type="button" className={css.gaining} aria-pressed={gaining} onClick={() => setGaining(!gaining)}>Adds damage</button>
        </div>
      )}
      {(text.trim() || gaining) && <p role="status" className="sr">{num(found!.length)} found</p>}
      {retry && <Failed error={`The engine could not rank these ${one}s again. The numbers are from before your last change.`} retry={retry} />}
      {tiles.length > 0 ? (
        <div ref={grid} role="group" aria-label={one === 'item' ? 'Swaps' : `${one === 'spell' ? 'Spells' : 'Passives'} to add`} className={small ? `${css.grid} ${css.small}` : css.grid} data-old={old || undefined} onKeyDown={move}>
          {tiles.map(c => (
            <button key={c.id} type="button" className={css.tile} aria-pressed={c.id === tried} data-shown={c === shown || undefined} tabIndex={c === stop ? 0 : -1}
              onPointerDown={() => { before.current = picked; }} onPointerEnter={event => { if (event.pointerType !== 'touch') setPicked(c.id); }} onFocus={() => setPicked(c.id)} onClick={event => press(c, event)}>
              <span className={css.pic}><Sprite icon={c.icon} name={c.name} size={small ? 40 : 44} bare /></span>
              <span className="sr">{c.name}</span>
              {c.doubt ? <span className={css.unsure}>{c.doubt.mark}</span> : <span className={css.gain}><Gain value={c.gain!} /><span className="sr"> DPS</span></span>}
              {c.id === best && c.id !== tried && <span className={css.best}>Best</span>}
            </button>
          ))}
        </div>
      ) : (
        <div className={css.none}><p>{gaining ? text.trim() ? 'Nothing that adds damage matches that.' : 'Nothing here adds damage to what you have.' : 'Nothing here has that in its name or effect.'}</p><Button kind="quiet" onClick={clear}>Show all again</Button></div>
      )}
      {shown && <Details choice={shown} {...{base, place, old, one}} on={shown.id === tried} onTry={() => { setPicked(shown.id); onTry(shown); }} />}
    </>
  );
}

const size = (text: string) => parseFloat(text.replaceAll(',', ''));

/** Everything about one choice. It is always there and never covers a tile, so the keyboard and touch reach it too. */
function Details({choice, base, place, old, one, on, onTry}: Pick<SwapsProps, 'base' | 'place' | 'old' | 'one'> & {choice: Choice; on: boolean; onTry: () => void}) {
  const {id, name, icon, kind, mod, gain = 0, doubt, item} = choice, {was, now} = useCompare(base, `${place} ${id}`, choice.put);
  const {stats, text} = factsOf(choice), before = lifeOf(was), after = lifeOf(now);
  const rows: [string, string | undefined, string | undefined][] = [['DPS', was && num(was.report.dps), was && num(now?.report.dps ?? was.report.dps + gain)],
    ...(['health', 'armor', 'dodge'].map((what, n): [string, string | undefined, string | undefined] => [what.replace(/^./, c => c.toUpperCase()), before[n]?.[0], after[n]?.[0]]))];
  return (
    <section aria-label={`About this ${one}`} aria-live="polite" className={css.box}>
      <div className={css.top}>
        <span className={css.shot}><Sprite icon={icon} name={name} size={56} bare /></span>
        <div className={css.name}><h4 className="wide">{name}</h4><span>{kind}, {mod}</span></div>
        <p className={old || doubt ? `${css.change} ${css.dim}` : css.change}><b className="wide"><Gain value={gain} /></b> DPS</p>
        <button type="button" className={css.try} onClick={onTry}>{on ? 'Undo' : 'Try it'}</button>
      </div>
      {doubt && <p className={css.doubt}><b>{doubt.title}</b> {doubt.text}</p>}
      {stats.length > 0 && <ul className={css.stats}>{stats.map(([value, what], n) => <li key={n}>{value && <b>{value}</b>} {what}</li>)}</ul>}
      {text ? <p className={css.text}>{text}</p> : !item?.stats.length && <p className={css.quiet}>The pack files list no effect for this one.</p>}
      <dl className={css.rows}>
        {rows.map(([what, a, b]) => (
          <div key={what}><dt>{what}</dt><dd>{a ?? '…'} <span aria-label="to">→</span> <b className={a && b && size(b) !== size(a) ? size(b) > size(a) ? css.up : css.down : undefined}>{b ?? '…'}</b></dd></div>
        ))}
      </dl>
    </section>
  );
}

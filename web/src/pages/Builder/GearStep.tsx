import {useEffect, useRef, useState, type ReactNode} from 'react';
import {useLocation, useSearchParams} from 'react-router';
import {itemNote, wornIn, type Worn} from '../../data/gear';
import type {Build, Catalog, Gear} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {Button} from '../../ui/Button';
import {Dialog} from '../../ui/Dialog';
import {Failed} from '../../ui/Failed';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {Sheet} from '../../ui/Sheet';
import {Sprite} from '../../ui/Sprite';
import {useNarrow} from '../../ui/useNarrow';
import type {Choice} from './choices';
import {CurioSlots, MoreExtras, Upgrading} from './GearExtras';
import css from './GearStep.module.css';
import {bestOf, Improve, useSwaps} from './Improve';
import {Late, Layout} from './Layout';
import {ResultBar} from './ResultBar';
import {lifeOf, useFrame} from './shared';
import {gearIn, inOrder, slotAt, slotsOf, type Slot} from './slots';

const GO = {back: {to: '/build/skills', name: 'Back'}, next: {to: '/build/spells', name: 'spells'}};
/** A place says what the best swap adds if that is at least this much of the damage. */
const WORTH = 0.1;
/** Builds with fewer curios than this show some of the empty places too. */
const CURIOS = 10;

export function GearStep() {
  const {build: kept, trial, result, keep} = useBuild(), {build, catalog} = useFrame(), {advanced} = usePrefs();
  const [params, setParams] = useSearchParams(), {state, key} = useLocation(), narrow = useNarrow(), [open, setOpen] = useState(false), [asking, setAsking] = useState(false);
  const slot = slotAt(build, params.get('slot')), {swaps, failed} = useSwaps(kept, catalog, slot);
  // "What to improve next" leads to a place, which on phones is a sheet.
  useEffect(() => { if (state?.open) setOpen(true); }, [state, key]);
  if (!catalog) return <Layout {...GO} main={<Panel><p role="status" className={css.quiet}>Loading the items</p></Panel>} />;

  const damage = (trial ? result?.before : result?.report.dps) ?? 0;
  function pick(to: Slot) {
    // Whoever goes on to another place keeps what is on trial.
    if (to.key !== slot.key) keep();
    setParams({slot: to.key}, {replace: true, preventScrollReset: true});
    setAsking(false);
    setOpen(true);
  }
  const place = (s: Slot, look: Look) => {
    const best = bestOf(swaps.get(s.key))?.gain, tried = trial?.key?.startsWith(`${s.key} item `);
    return <Place key={s.key} slot={s} gear={gearIn(build, s)} catalog={catalog} look={look} small={narrow} selected={s.key === slot.key} onClick={() => pick(s)}
      gain={best !== undefined && !tried && (look === 'empty' || best >= damage * WORTH) ? best : undefined} />;
  };
  const slots = slotsOf(build), curios = inOrder(slots.filter(s => s.on === 'curio')), bare = curios.filter(s => !gearIn(build, s).item);
  const some = bare.slice(0, Math.max(0, CURIOS - curios.length + bare.length)), empty = bare.filter(s => !some.includes(s) && s.key !== slot.key), full = curios.filter(s => !empty.includes(s));
  const hands = slots.slice(0, 2), armor = slots.slice(2, 6), worn = wornIn(catalog, gearIn(build, slot));
  const extras = {build, catalog, slot, worn}, name = `${empty.length} empty curio slot${empty.length === 1 ? '' : 's'}`;
  const side = <Side build={build} catalog={catalog} slot={slot} worn={worn} swaps={swaps.get(slot.key)} retry={failed.get(slot.key)} narrow={narrow} />;
  return (
    <Layout {...GO}
      main={<>
        {narrow ? <>
          <Group title="Weapons">{hands.map(s => place(s, 'row'))}</Group>
          <Group title="Armor">{armor.map(s => place(s, 'row'))}</Group>
          {full.length > 0 && <Group title="Curios">{full.map(s => place(s, 'row'))}</Group>}
        </> : (
          <section aria-label="Equipped gear" className={css.doll}>
            <div className={css.body}>
              <div className={css.armor}>{armor.map(s => place(s, 'row'))}</div>
              <Hero slot={slot} worn={worn} />
              <div className={css.curios}>
                {full.map(s => place(s, 'tile'))}
                {empty.length > 0 && <button type="button" className={css.rest} aria-label={name} title={name} onClick={() => setAsking(true)}>+{empty.length}</button>}
              </div>
            </div>
            <div className={css.hands}>{hands.map(s => place(s, 'hand'))}</div>
          </section>
        )}
        {narrow && empty.length > 0 && <Button onClick={() => setAsking(true)}>{name}</Button>}
        {asking && <Dialog title="Empty curio slots" onClose={() => setAsking(false)}><div className={css.empties}>{empty.map(s => place(s, 'empty'))}</div></Dialog>}
        {narrow && advanced && <Late><CurioSlots catalog={catalog} /></Late>}
        {narrow && !advanced && <Late><Panel tight title="What to improve next"><Improve /></Panel></Late>}
      </>}
      side={narrow ? open && (
        <Sheet title={worn?.name ?? 'Empty'} over={slot.label} start={worn && <Sprite icon={worn.icon} name={worn.name} size={64} bare />} onClose={() => setOpen(false)} foot={<ResultBar />}>{side}</Sheet>
      ) : side}
      below={advanced && !narrow && <><MoreExtras key={slot.key} {...extras} /><Late><CurioSlots catalog={catalog} /></Late></>} />
  );
}

const Group = ({title, children}: {title: string; children: ReactNode}) => <section aria-label={title} className={css.group}><h3>{title}</h3>{children}</section>;

type Look = 'row' | 'tile' | 'hand' | 'empty';
const PICTURE = {row: [60, 8], small: [54, 7], tile: [58, 9], hand: [64, 8], empty: [44, 6]} as const;

/** Whether something else lies in a place than when the page opened, so that it may drop in. */
function useNew(name?: string) {
  const first = useRef(name);
  if (first.current !== name) first.current = undefined;
  return first.current !== name && name !== undefined;
}

/** A place for gear, and what is in it. */
function Place({slot, gear, catalog, look, small, selected, gain, onClick}: {small: boolean; slot: Slot; gear: Gear; catalog: Catalog; look: Look; selected: boolean; gain?: number; onClick: () => void}) {
  const worn = wornIn(catalog, gear), [size, pad] = PICTURE[small && look === 'row' ? 'small' : look], stones = worn ? [...gear.affixes, ...gear.gems] : [], fresh = useNew(worn?.name), text = `${slot.label}: ${worn?.name ?? 'empty'}`;
  return (
    <button type="button" className={`${css.place} ${css[look]}`} aria-pressed={selected} onClick={onClick} {...(look === 'tile' && {'aria-label': text, title: text})}>
      <span className={css.pic} style={{width: size, height: size}}>
        {worn ? <span key={worn.name} className={fresh ? css.drop : undefined}><Sprite icon={worn.icon} name={worn.name} size={size - 2 * pad} bare /></span> : <Icon name="plus" size={20} />}
      </span>
      {look !== 'tile' && (
        <span className={css.name}>
          <span>{slot.label}{stones.length > 0 && <span className={css.stones} title={`${gear.gems.length} gems, ${gear.affixes.length} affixes`}>{stones.map((s, n) => <i key={n} style={{background: `var(--${s.rarity})`}} />)}</span>}</span>
          {look !== 'empty' && <b>{worn?.name ?? 'Empty'}</b>}
        </span>
      )}
      {gain !== undefined && look !== 'tile' && <span className={css.gain}><Gain value={gain} /><span className="sr"> DPS with the best swap</span></span>}
    </button>
  );
}

/** What lies in the chosen place, large. */
function Hero({slot, worn}: {slot: Slot; worn: Worn | null}) {
  const fresh = useNew(worn && `${slot.key} ${worn.name}` || undefined), stats = worn?.item?.stats.slice(0, 4) ?? [];
  return (
    <div className={css.hero}>
      {worn ? <span key={`${slot.key} ${worn.name}`} className={fresh ? css.drop : undefined}><Sprite icon={worn.icon} name={worn.name} size={192} bare /></span> : <span className={css.none} />}
      <span className={css.label}>{slot.label}</span>
      <h3 className="wide">{worn?.name ?? 'Empty'}</h3>
      {stats.length > 0 ? <ul>{stats.map(s => { const [value, ...rest] = s.text.split(' '); return <li key={s.text}><b>{value}</b> {rest.join(' ')}</li>; })}</ul> : worn?.item && <p>{itemNote(worn.item)}</p>}
    </div>
  );
}

/** Beside the gear, or in a sheet on phones: the best swaps, and all that can be changed about the item. */
function Side({build, catalog, slot, worn, swaps, retry, narrow}: {build: Build; catalog: Catalog; slot: Slot; worn: Worn | null; swaps?: Choice[]; retry?: () => void; narrow: boolean}) {
  const {trial, tryIt, drop, keep, result} = useBuild(), {advanced} = usePrefs();
  const keyOf = (id: string) => `${slot.key} item ${id}`, tried = trial?.key?.startsWith(keyOf('')) ? trial : null;
  const best = swaps?.slice(0, 3) ?? [], other = tried && swaps?.find(c => keyOf(c.id) === tried.key);
  const list = other && !best.includes(other) ? [...best, other] : best, most = Math.max(1, best[0]?.gain ?? 0);
  function attempt(choice: Choice) {
    if (trial?.key === keyOf(choice.id)) return drop();
    // Something else about this item, such as an affix, stays.
    if (trial && !tried) keep();
    tryIt(b => choice.put(gearIn(b, slot)), choice.name, {key: keyOf(choice.id)});
  }
  return (
    <>
      <div className={css.swaps}>
        <div className={css.over}><h3>{narrow ? 'Best swaps, by change in DPS' : `Best swaps for ${slot.label}`}</h3>{!narrow && <span title="Damage per second: average damage over one minute of steady fighting.">Change in DPS</span>}</div>
        {list.map((c, n) => <Swap key={c.id} choice={c} first={n === 0 && c.gain! >= 0.5 && !c.doubt} most={most} on={trial?.key === keyOf(c.id)} onClick={() => attempt(c)} />)}
        {!swaps && (retry ? <Failed error="The engine could not rank these items." retry={retry} /> : <p role="status" className={css.busy}>Trying every item in this slot</p>)}
        {swaps && !list.length && <p className={css.quiet}>Nothing else fits this slot.</p>}
        {best.length > 0 && best[0]!.gain! < 0.5 && <p className={css.quiet}>{worn ? 'Nothing here adds damage to what you have.' : 'Nothing here adds damage. It may still help in other ways.'}</p>}
        <Button wide to={`/build/gear/browse?slot=${slot.key}`}>Browse all items for this slot</Button>
      </div>
      {!advanced && !narrow && tried && result?.was && <Compare name={tried.label} was={result.was} now={result} />}
      {!advanced && !tried && !narrow && <Panel tight title="What to improve next"><Improve /></Panel>}
      {advanced && <Upgrading key={slot.key} {...{build, catalog, slot, worn}} />}
      {advanced && narrow && <MoreExtras key={`${slot.key} more`} {...{build, catalog, slot, worn}} />}
    </>
  );
}

function Swap({choice, first, most, on, onClick}: {choice: Choice; first: boolean; most: number; on: boolean; onClick: () => void}) {
  return (
    <button type="button" className={css.swap} aria-pressed={on} onClick={onClick}>
      <span className={css.shot}><Sprite icon={choice.icon} name={choice.name} size={52} bare /></span>
      <span className={css.what}><span><b>{choice.name}</b>{first && <i>Best</i>}</span><span>{choice.doubt && <em>{choice.doubt.title} </em>}{choice.note}</span></span>
      <span className={css.end}><span className="wide"><Gain value={choice.gain!} /><span className="sr"> DPS</span></span><span>{on ? 'Undo' : 'Try it'}</span></span>
      <span className={css.bar} style={{width: `${Math.max(0, choice.gain!) / most * 100}%`}} />
    </button>
  );
}

type Results = Parameters<typeof lifeOf>[0] & {report: {dps: number}};
function Compare({name, was, now}: {name: string; was: Results; now: Results}) {
  const before = lifeOf(was), rows = [['DPS', num(was.report.dps), num(now.report.dps)], ...lifeOf(now).map(([value, what], n) => [what!.replace(/^./, c => c.toUpperCase()), before[n]?.[0] ?? '0', value!])];
  const size = (text: string) => parseFloat(text.replaceAll(',', ''));
  return (
    <Panel tight title={`With ${name}`}>
      <table className={css.compare}>
        <thead className="sr"><tr><th>Number</th><th>Before</th><th>After</th></tr></thead>
        <tbody>{rows.map(([what, a, b]) => <tr key={what}><th scope="row">{what}</th><td>{a}</td><td aria-hidden="true">→</td><td className={size(b!) > size(a!) ? css.up : size(b!) < size(a!) ? css.down : undefined}>{b}</td></tr>)}</tbody>
      </table>
    </Panel>
  );
}


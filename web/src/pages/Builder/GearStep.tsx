import {useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {useLocation, useSearchParams} from 'react-router';
import {itemNote, statsOf, wornIn, type Worn} from '../../data/gear';
import {removeSlot} from '../../engine/logic.js';
import type {Catalog, Gear} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {Button} from '../../ui/Button';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {Panel} from '../../ui/Panel';
import {Sheet} from '../../ui/Sheet';
import {Sprite} from '../../ui/Sprite';
import {useNarrow} from '../../ui/useNarrow';
import {extrasOf} from '../../data/parts';
import {AddWeapon} from './AddWeapon';
import {adds, type Choice} from './choices';
import {AddSlot, MoreExtras, Upgrading} from './GearExtras';
import css from './GearStep.module.css';
import {curioGroups, isFilled} from './gearViews';
import {bestOf, useSwaps} from './Improve';
import {Layout} from './Layout';
import {DpsNote, KindSwitch, MakeWeapon} from './MakeWeapon';
import {ResultBar} from './ResultBar';
import {handRows} from './results';
import {useFrame} from './shared';
import {gearIn, inHand, slotAt, slotsOf, slotWarning, type Slot} from './slots';
import {Swaps, SwapsNote} from './Swaps';
import {makeOf, type Make} from './weapon';

const GO = {back: {to: '/build/skills', name: 'Back'}, next: {to: '/build/spells', name: 'spells'}};
/** A weapon or armor place says what the best swap adds if that is at least this much of the damage. */
const WORTH = 0.1;
/** Curio places and the switch between the two sides say it from this DPS on. */
const WORTH_DPS = 10;

type Side = 'gear' | 'curio';
const sideOf = (slot: Slot): Side => slot.on === 'curio' ? 'curio' : 'gear';
/** The place that was open last on each side, for as long as the same build is open. */
let last: {build: string} & Partial<Record<Side, string>> = {build: ''};

export function GearStep() {
  const {build: kept, trial, result, change, keep, drop, tryIt} = useBuild(), {build, catalog} = useFrame(), {advanced} = usePrefs();
  const [params, setParams] = useSearchParams(), {state, key} = useLocation(), narrow = useNarrow();
  const [open, setOpen] = useState(() => params.has('make')), [idleOpen, setIdleOpen] = useState<boolean | null>(null), [adding, setAdding] = useState(false);
  const slot = slotAt(build, params.get('slot')), side = sideOf(slot), keyOf = (id: string) => `${slot.key} item ${id}`;
  const tried = trial?.key?.startsWith(keyOf('')) ? trial.key.slice(keyOf('').length) : undefined;
  // An item on trial in this place is compared with what it replaces. Anything else on trial counts as part of the build.
  const base = tried === undefined ? build : kept!, {swaps, old, failed} = useSwaps(base, catalog, slot), fitting = swaps.get(slot.key), list = useMemo(() => fitting?.filter(c => !c.parts), [fitting]);
  const make = makeOf(slot, gearIn(build, slot), params.get('make'));
  if (last.build !== build.id) last = {build: build.id};
  last[side] = slot.key;
  // "What to improve next" leads to a place, which on phones is a sheet.
  useEffect(() => { if (state?.open) setOpen(true); }, [state, key]);
  useEffect(() => setIdleOpen(null), [advanced]);
  // A press on "Next" or on a way to a weapon takes its button away, so the focus goes to the side or the step that opens.
  const moving = useRef(false);
  useEffect(() => {
    if (moving.current) document.querySelector<HTMLElement>('[data-open]')?.focus();
    moving.current = false;
  }, [make]);
  if (!catalog) return <Layout {...GO} main={<Panel><p role="status" className={css.quiet}>Loading the items</p></Panel>} />;

  const goTo = (to: string) => setParams({slot: to}, {replace: true, preventScrollReset: true});
  function turnTo(to: Make, move = false) {
    moving.current = move;
    setParams({slot: slot.key, make: to}, {replace: true, preventScrollReset: true});
  }
  function shut() {
    setOpen(false);
    if (params.has('make')) goTo(slot.key);
  }
  function pick(to: Slot) {
    // Whoever goes on to another place keeps what is on trial.
    if (to.key !== slot.key) keep();
    goTo(to.key);
    setOpen(true);
  }
  function attempt(choice: Choice) {
    if (tried === choice.id) return drop();
    // Something else on trial, such as an affix or an item on the other side, stays.
    if (tried === undefined) keep();
    tryIt(choice.put, choice.name, {key: keyOf(choice.id)});
  }

  const slots = slotsOf(build), gearSlots = slots.slice(0, 6), curios = slots.slice(6), damage = (trial ? result?.before : result?.report.dps) ?? 0;
  const best = (s: Slot) => { const found = swaps.get(s.key); return found && (bestOf(found)?.gain ?? 0); };
  const top = (of: Slot[]) => of.reduce<{slot?: Slot; gain: number}>((most, s) => (best(s) ?? 0) > most.gain ? {slot: s, gain: best(s)!} : most, {gain: 0});
  function turn(to: Side) {
    if (to === side) return;
    if (to === 'curio' && !curios.length) return setAdding(true);
    const before = slots.find(s => s.key === last[to] && sideOf(s) === to);
    goTo((before ?? (to === 'curio' ? top(curios).slot ?? curioGroups(build, best).worn[0] ?? curios[0]! : slots[0]!)).key);
  }
  function remove() {
    const all = curios.filter(s => s.kind === slot.kind), nth = all.findIndex(s => s.key === slot.key), left = all.length - 1;
    change(b => removeSlot(b, slot.kind!, slot.n));
    const next = left > 1 ? `${slot.kind}-${Math.min(nth + 1, left)}` : left ? slot.kind! : curios.find(s => s.kind !== slot.kind)?.key;
    delete last.curio;
    goTo(next ?? 'weapon');
    setOpen(false);
  }

  const place = (s: Slot, look: Look) => {
    const gain = best(s) ?? 0, here = trial?.key?.startsWith(`${s.key} `) && s.key === slot.key, shows = !here && (look === 'curio' ? gain >= (isFilled(build, s) ? WORTH_DPS : 0) && adds(gain) : gain >= damage * WORTH && gain > 0);
    return <Place key={s.key} slot={s} gear={gearIn(build, s)} catalog={catalog} look={look} small={narrow} selected={s.key === slot.key} old={old.has(s.key)} onClick={() => pick(s)}
      gain={shows ? gain : undefined} warning={look === 'curio' ? slotWarning(build, s, catalog.default_slots) : undefined} />;
  };
  const worn = wornIn(catalog, gearIn(build, slot)), extras = {build, catalog, slot, worn}, warning = slotWarning(build, slot, catalog.default_slots);
  const tab = (of: Side, name: string, all: Slot[]) => {
    const gain = top(all).gain, on = side === of, hint = !on && gain >= WORTH_DPS;
    return (
      <button type="button" aria-pressed={on} onClick={() => turn(of)}>
        <span>{name}</span> <span className={css.count}>{all.filter(s => isFilled(build, s)).length} of {all.length}</span>{hint && <> <span className={css.hint}><Gain value={gain} /><span className="sr"> DPS with the best swap</span></span></>}
      </button>
    );
  };
  const views = <div role="group" aria-label="What to show" className={css.views}>{tab('gear', 'Weapons and armor', gearSlots)}{tab('curio', 'Curios', curios)}</div>;

  const {worn: full, able, idle} = curioGroups(build, best), showIdle = idleOpen ?? (advanced || idle.some(s => s.key === slot.key));
  const groups = (
    <>
      {full.length > 0 && <Group title="Equipped" curios>{full.map(s => place(s, 'curio'))}</Group>}
      {able.length > 0 && <Group title="Empty, can add damage" curios>{able.map(s => place(s, 'curio'))}</Group>}
      {idle.length > 0 && (
        <div>
          <button type="button" className={css.more} aria-expanded={showIdle} onClick={() => setIdleOpen(!showIdle)}>{showIdle ? 'Hide' : 'Show'} {idle.length} empty slot{idle.length === 1 ? ' that adds' : 's that add'} no damage</button>
          {showIdle && <div className={css.curios}>{idle.map(s => place(s, 'curio'))}</div>}
        </div>
      )}
    </>
  );

  const parts = gearIn(build, slot).parts, extra = parts && extrasOf(catalog, parts).join(', ');
  const made = parts && inHand(slot) && <>
    {slot.on === 'weapon' && result && <ul className={css.stats}>{handRows('weapon', result).slice(1, 3).map(({name, now}) => <li key={name}><b>{now}</b> {name.toLowerCase()}</li>)}</ul>}
    {extra && <p>{extra}</p>}
  </>;

  const title = make === 'ask' ? 'Add a weapon' : make ? slot.label : `Swaps for ${slot.label}`;
  const browse = <SwapsNote list={list} browse={`/build/gear/browse?slot=${slot.key}`} />;
  const note = make === 'ask' ? null : make && make !== 'ready' ? <DpsNote /> : browse;
  const finished = <Swaps key={slot.key} list={list} old={old.has(slot.key)} retry={failed.get(slot.key)} base={base} place={slot.key} tried={tried} onTry={attempt} small={narrow} low={inHand(slot)} />;
  const swapsHere = !make || !inHand(slot) ? finished : make === 'ask' ? <AddWeapon {...{slot, build, catalog}} swaps={fitting} onMake={to => turnTo(to, true)} /> : <>
    <KindSwitch slot={slot} make={make} onMake={turnTo} />
    {make === 'ready' ? finished : <MakeWeapon key={`${slot.key} made`} {...{slot, build, catalog, make, advanced}} onMake={turnTo} />}
  </>;
  return (
    <>
      <Layout {...GO} split="even"
        main={narrow ? <>
          {views}
          {side === 'gear' ? <>
            <Group title="Weapons">{gearSlots.slice(0, 2).map(s => place(s, 'row'))}</Group>
            <Group title="Armor">{gearSlots.slice(2).map(s => place(s, 'row'))}</Group>
          </> : groups}
          {side === 'curio' && advanced && <Button onClick={() => setAdding(true)}>Add a slot</Button>}
        </> : (
          <section aria-label="Equipped gear" className={side === 'gear' ? `${css.doll} ${css.glow}` : css.doll}>
            <div className={css.over}>{views}</div>
            {side === 'gear' ? <>
              <div className={css.body}>
                <div className={css.armor}>{gearSlots.slice(2).map(s => place(s, 'row'))}</div>
                <Hero slot={slot} worn={worn}>{made}</Hero>
              </div>
              <div className={css.hands}>{gearSlots.slice(0, 2).map(s => place(s, 'hand'))}</div>
            </> : <>
              <div className={css.groups}>{groups}</div>
              <Strip slot={slot} worn={worn} warning={warning}>{advanced && <>
                <button type="button" onClick={() => setAdding(true)}>Add a slot</button>
                <button type="button" onClick={remove}>Remove this slot</button>
              </>}</Strip>
            </>}
          </section>
        )}
        side={narrow ? open && (
          <Sheet title={title} sub={note} onClose={shut} foot={<ResultBar />}>
            {swapsHere}
            {advanced && <><Upgrading key={slot.key} {...extras} /><MoreExtras key={`${slot.key} more`} {...extras} /></>}
            {advanced && side === 'curio' && <Button onClick={remove}>Remove this slot</Button>}
          </Sheet>
        ) : <>
          <div className={css.title}><h3>{title}</h3>{note}</div>
          {swapsHere}
          {advanced && <Upgrading key={`${slot.key} upgrades`} {...extras} />}
        </>}
        below={advanced && !narrow && <MoreExtras key={slot.key} {...extras} />} />
      {adding && <AddSlot catalog={catalog} kind={slot.kind} onClose={() => setAdding(false)} onAdded={goTo} />}
    </>
  );
}

const Group = ({title, curios = false, children}: {title: string; curios?: boolean; children: ReactNode}) => <section aria-label={title} className={css.group}><h3>{title}</h3>{curios ? <div className={css.curios}>{children}</div> : children}</section>;

type Look = 'row' | 'hand' | 'curio';
/** The tile, and the space around the picture in it. */
const PICTURE = {row: [60, 8], small: [54, 7], hand: [64, 8], curio: [54, 7]} as const;

/** Whether something else lies in a place than when the page opened, so that it may drop in. */
function useNew(name?: string) {
  const first = useRef(name);
  if (first.current !== name) first.current = undefined;
  return first.current !== name && name !== undefined;
}

type PlaceProps = {slot: Slot; gear: Gear; catalog: Catalog; look: Look; small: boolean; selected: boolean; /** What the best swap adds, if that is worth a word. */ gain?: number; old: boolean; warning?: string; onClick: () => void};
/** A place for gear, and what is in it. */
function Place({slot, gear, catalog, look, small, selected, gain, old, warning, onClick}: PlaceProps) {
  const worn = wornIn(catalog, gear), [size, pad] = PICTURE[small && look === 'row' ? 'small' : look], stones = worn && look !== 'curio' ? [...gear.affixes, ...gear.gems] : [], fresh = useNew(worn?.name);
  const change = gain !== undefined && <span className={old ? `${css.gain} ${css.old}` : css.gain}><Gain value={gain} /><span className="sr"> DPS with the best swap</span></span>;
  const some = (n: number, one: string, many = `${one}s`) => n ? [`${n} ${n === 1 ? one : many}`] : [], holds = worn ? [...some(gear.affixes.length, 'affix', 'affixes'), ...some(gear.gems.length, 'gem'), ...some(gear.enchants.length, 'enchantment')].join(', ') : '';
  return (
    <button type="button" title={holds || undefined} className={`${css.place} ${css[look]}`} aria-pressed={selected} onClick={onClick}>
      <span className={css.pic} style={{width: size, height: size}}>
        {worn ? <span key={worn.name} className={fresh ? css.drop : undefined}><Sprite icon={worn.icon} name={worn.name} size={size - 2 * pad} bare /></span> : <Icon name="plus" size={20} />}
      </span>
      <span className={css.name}>
        <span>{slot.label}{stones.length > 0 && <span className={css.stones}>{stones.map((s, n) => <i key={n} style={{background: `var(--${s.rarity})`}} />)}</span>}{look === 'curio' && <> {change}</>}</span> <b>{worn?.name ?? 'Empty'}</b>
        {warning && <> <em>{warning}</em></>}
      </span>
      {look !== 'curio' && <> {change}</>}
    </button>
  );
}

const Stats = ({worn}: {worn: Worn}) => {
  const stats = worn.item ? statsOf(worn.item) : [];
  return stats.length ? <ul className={css.stats}>{stats.map(([value, what], n) => <li key={n}>{value && <b>{value}</b>} {what}</li>)}</ul> : worn.item && itemNote(worn.item) ? <p>{itemNote(worn.item)}</p> : null;
};

/** What lies in the chosen place, large. */
function Hero({slot, worn, children}: {slot: Slot; worn: Worn | null; children?: ReactNode}) {
  const fresh = useNew(worn && `${slot.key} ${worn.name}` || undefined);
  return (
    <div className={css.hero}>
      {worn ? <span key={`${slot.key} ${worn.name}`} className={fresh ? css.drop : undefined}><Sprite icon={worn.icon} name={worn.name} size={192} bare /></span> : <span className={css.hole} />}
      <span className={css.label}>{slot.label}</span>
      <h3 className="wide">{worn?.name ?? 'Empty'}</h3>
      {worn && <Stats worn={worn} />}
      {children}
    </div>
  );
}

/** The same for a curio, in one line below the others. */
function Strip({slot, worn, warning, children}: {slot: Slot; worn: Worn | null; warning?: string; children?: ReactNode}) {
  return (
    <section aria-label="Open slot" className={css.strip}>
      {worn ? <Sprite icon={worn.icon} name={worn.name} size={64} bare /> : <span className={css.hole} />}
      <div className={css.what}><span className={css.label}>{slot.label}</span><h3 className="wide">{worn?.name ?? 'Empty'}</h3>{worn && <Stats worn={worn} />}{warning && <p className={css.warning}>{warning}</p>}</div>
      {children}
    </section>
  );
}

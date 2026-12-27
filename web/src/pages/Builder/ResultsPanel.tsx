import {useEffect, useRef, type ReactNode} from 'react';
import {lists, useList} from '../../data/useList';
import {numberRows, switchTo} from '../../engine/logic.js';
import type {Build, Stack, Target} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {Icon} from '../../ui/Icon';
import {Meter} from '../../ui/Meter';
import {num, percent} from '../../ui/number';
import {Select} from '../../ui/Select';
import {useNarrow} from '../../ui/useNarrow';
import {Damage, TrialLine, Trouble, useDim} from './Damage';
import {Improve} from './Improve';
import {costRows, damageOf, halves, lifeRows, SECTIONS, shareOf, statRows, weaponRows, type Row, type SectionId} from './results';
import css from './ResultsPanel.module.css';

/** Where the focus goes when the panel opens: to its top, or to what is wrong. */
export type Aim = 'top' | 'fix';
type NumberRow = {name: string; label: string; value: number; set: boolean; back: number | null};
const CUSTOM = 'Custom target';
const ROLLS = [{value: 'low', name: 'Lowest'}, {value: 'middle', name: 'Middle'}, {value: 'high', name: 'Highest'}];

/** The results in full, from top to bottom: what the bar shows, and then every number the engine has for the build. */
export function ResultsPanel({aim, onHide, onGo}: {aim?: Aim | null; onHide: () => void; /** After a press on something that leads to another page. */ onGo?: () => void}) {
  const {build: kept, trial, result, adjust, error} = useBuild(), {folds, setFolds} = usePrefs(), {list: catalog} = useList(lists.catalog), narrow = useNarrow(), dim = useDim();
  const hide = useRef<HTMLButtonElement>(null), fix = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (aim === 'fix') setFolds({fix: true});
    (aim === 'fix' ? fix : aim ? hide : null)?.current?.focus();
  }, [aim]);

  const build = trial?.build ?? kept, was = trial && !error ? result?.was : null, isOpen = (id: SectionId) => folds[id] ?? !SECTIONS.some(s => s.id === id && 'shut' in s);
  const allOpen = SECTIONS.every(s => isOpen(s.id));
  const flipAll = () => setFolds(Object.fromEntries(SECTIONS.filter(s => !allOpen || 'shut' in s).map(s => [s.id, !allOpen])));
  if (!build) return null;

  function contents() {
    if (!build || !result) return null;
    const {report, analysis, warnings} = result, stacks: Record<Stack['kind'], NumberRow[]> = numberRows(report.stacks, build.stacks), before = was && numberRows(was.report.stacks, build.stacks) as typeof stacks;
    const numbers = (kind: Stack['kind']) => stacks[kind].map(s => {
      const old = before?.[kind].find(b => b.name === s.name)?.value;
      return (
        <NumberField key={s.name} label={s.label} value={s.value} was={old !== undefined && old !== s.value ? old : undefined} back={s.back} onSet={value => adjust(b => { if (value === null) delete b.stacks[s.name]; else b.stacks[s.name] = value; })} />
      );
    });
    const damage = damageOf(result, was), uncounted = report.uncounted, all: Record<SectionId, {count?: number; body: ReactNode} | null> = {
      parts: {body: damage.length ? <ul className={css.parts}>{damage.map(p => (
        <li key={p.name}>
          <div className={css.row}><b>{p.name}</b><span><Value {...p} /> <small>{shareOf(p.share)}</small></span></div>
          <i aria-hidden="true"><i style={{width: percent(p.share)}} /></i>
          {p.detail && <p>{p.detail}</p>}
        </li>
      ))}</ul> : <p className={css.quiet}>Nothing in this build deals damage yet.</p>},
      fix: {count: warnings.length || undefined, body: warnings.length ? <ul className={css.fixes}>{warnings.map((w, n) => <li key={n}><b>{w.place}.</b> {w.text}</li>)}</ul> : <p className={css.quiet}>The pack allows all of this.</p>},
      next: {body: <Improve onGo={onGo} />},
      weapon: {body: report.weapon.hit > 0 ? <><p className={css.quiet}>{report.weapon.name}</p><Rows of={weaponRows(result, was)} /></> : <p className={css.quiet}>No weapon that hits.</p>},
      alive: {body: <Rows of={lifeRows(result, was)} />},
      active: report.situations.length ? {body: <>
        <p className={css.quiet}>Turn on what is true in your fight. Off means it is not counted.</p>
        {report.situations.map(s => <Check key={s.name} name={s.name} note={s.from.every(f => s.name.startsWith(f)) ? undefined : from(s.from)} title={s.from.join(', ')} on={s.on} onChange={on => adjust(b => { b.switches = switchTo(b.switches, s.name, on); })} />)}
      </>} : null,
      stacks: stacks.count.length ? {body: numbers('count')} : null,
      rates: stacks.rate.length ? {count: stacks.rate.length, body: <><p className={css.quiet}>These depend on the fight, so they count as zero until you set them.</p>{numbers('rate')}</>} : null,
      averages: stacks.average.length ? {count: stacks.average.length, body: <><p className={css.quiet}>Worked out from chance, hits per second, duration and cooldown. Change one to try another number.</p>{numbers('average')}</>} : null,
      ratings: {body: <div className={css.ratings}>{analysis.ratings.map(r => {
        const old = was?.analysis.ratings.find(o => o.name === r.name), score = halves(r.score);
        return <Meter key={r.name} name={r.name} score={score} was={old && halves(old.score) !== score ? halves(old.score) : undefined} why={r.why.replace(' per second against ', ' DPS against ')} />;
      })}</div>},
      good: {body: <>
        {analysis.strengths.length > 0 && <ul aria-label="Good at" className={css.good}>{analysis.strengths.map(t => <li key={t}>{t}</li>)}</ul>}
        {analysis.weaknesses.length > 0 && <ul aria-label="Watch out for" className={css.watch}>{analysis.weaknesses.map(t => <li key={t}>{t}</li>)}</ul>}
        {!analysis.strengths.length && !analysis.weaknesses.length && <p className={css.quiet}>Nothing stands out.</p>}
      </>},
      feed: analysis.synergies.length ? {count: analysis.synergies.length, body: analysis.synergies.map(s => <p key={s.name} className={css.feed}><b>{s.name}.</b> <span>Started by</span> {s.makers.join(', ')}. <span>Used by</span> {s.users.join(', ')}.</p>)} : null,
      stats: {count: report.stats.length, body: <><p className={css.quiet}>Press a stat to see where it comes from.</p>{statRows(result, was).map(s => (
        <details key={s.name} className={css.stat}>
          <summary className={css.row}><span>{s.name}</span><Value {...s} /></summary>
          {s.sources.length ? <ul>{s.sources.map((x, n) => <li key={n} className={css.row}><span>{x.from}</span><span>{x.text}</span></li>)}</ul> : <p>{s.now === 'none' ? 'Nothing gives this any more.' : 'Base value, nothing changes it.'}</p>}
        </details>
      ))}</>},
      cost: {body: <Rows of={costRows(result, was)} />},
      count: {body: <>
        <Check name="Exploits" note="Removes the limits on stacks, mana and copied gems." on={build.exploits} onChange={on => adjust(b => { b.exploits = on; })} />
        <div className={css.select}><Select named label="Affix rolls" value={build.roll} options={ROLLS} onChange={value => adjust(b => { b.roll = value as Build['roll']; })} /></div>
      </>},
      uncounted: {count: uncounted.length || undefined, body: <>
        {uncounted.length > 0 && <ul className={css.plain}>{uncounted.map(t => <li key={t}>{t}</li>)}</ul>}
        {report.no_damage.length > 0 && <p className={css.harmless}><span>Deals no damage itself:</span> {report.no_damage.join(', ')}.</p>}
        {report.notes.map(t => <p key={t} className={css.quiet}>{t}</p>)}
      </>},
    };
    return SECTIONS.map(({id, name}) => {
      const part = all[id], on = isOpen(id);
      return part && (
        <section key={id} aria-label={name} className={css.section}>
          <h3><button ref={id === 'fix' ? fix : undefined} type="button" aria-expanded={on} onClick={() => setFolds({[id]: !on})}><Icon name="right" size={16} /><span>{name}</span>{part.count !== undefined && <small>{part.count}</small>}</button></h3>
          {on && <div className={css.body}>{part.body}</div>}
        </section>
      );
    });
  }

  const {target} = build, same = (t: Target) => t.name === target.name && t.health === target.health && t.armor === target.armor && t.count === target.count;
  const targets = catalog?.targets ?? [], preset = targets.findIndex(same), setTarget = (change: Partial<Target>) => adjust(b => { b.target = {...b.target, name: CUSTOM, ...change}; });
  const report = result?.report, burst = report && num(report.burst), burstWas = was && num(was.report.burst), group = report && target.count > 1 && num(report.total), groupWas = was && num(was.report.total);
  return (
    <div className={css.panel}>
      <div className={css.top}>
        <div className={css.head}>
          <div><h2>Results</h2><Damage /></div>
          <button ref={hide} type="button" className={css.hide} onClick={onHide}>{narrow ? 'Close' : 'Hide'}</button>
        </div>
        {report && <p className={`${css.quiet} ${dim ?? ''}`}>
          {burstWas && burstWas !== burst && <>{burstWas} <Arrow /> </>}{burst} DPS in the first 10 seconds
          {group && <><br />{groupWas && groupWas !== group && <>{groupWas} <Arrow /> </>}{group} DPS on the whole group</>}
        </p>}
        <TrialLine />
        <div className={css.select}><Select named label="Target" value={String(preset)} onChange={value => setTarget(targets[+value] ?? {})} options={[...targets.map((t, n) => ({value: String(n), name: t.armor ? `${t.name}, ${t.armor} armor` : t.name})), {value: '-1', name: CUSTOM}]} /></div>
      </div>
      <Trouble />
      {catalog && preset < 0 && <div className={css.custom}>
        <NumberField label="Health" value={target.health} onSet={value => setTarget({health: value ?? 0})} />
        <NumberField label="Armor" value={target.armor} onSet={value => setTarget({armor: value ?? 0})} />
        <NumberField label="How many" min={1} value={target.count} onSet={value => setTarget({count: Math.round(value ?? 1)})} />
      </div>}
      <div className={dim}>{contents() ?? <p role="status" className={css.quiet}>Working it out</p>}</div>
      {result && <button type="button" className={css.all} onClick={flipAll}>{allOpen ? 'Close the long lists' : 'Open everything'}</button>}
    </div>
  );
}

const from = (names: string[]) => `From ${names.length > 3 ? `${names.slice(0, 2).join(', ')} and ${names.length - 2} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}`;
const Arrow = () => <span aria-label="to">→</span>;
const Value = ({now, was, better}: Row) => was === undefined ? <b>{now}</b> : <span><span className={css.was}>{was} <Arrow /></span> <b className={better === undefined ? undefined : better ? css.up : css.down}>{now}</b></span>;
const Rows = ({of}: {of: Row[]}) => <ul className={css.plain}>{of.map(r => <li key={r.name} className={css.row}><span>{r.name}</span><Value {...r} /></li>)}</ul>;

const Check = ({name, note, title, on, onChange}: {name: string; note?: string; title?: string; on: boolean; onChange: (on: boolean) => void}) => (
  <label className={css.check} title={title}><input type="checkbox" checked={on} onChange={event => onChange(event.target.checked)} /><span>{name}{note && <> <small>{note}</small></>}</span></label>
);

/** A number the player can set. It counts once they are done: on Enter, on leaving the field and on a press on its arrows. */
function NumberField({label, value, was, back, min = 0, onSet}: {label: string; value: number; /** Without the trial. */ was?: number; /** The average that an own number took the place of. */ back?: number | null; min?: number; onSet: (value: number | null) => void}) {
  const box = useRef<HTMLInputElement>(null), latest = useRef({value, onSet});
  latest.current = {value, onSet};
  // React has no event for "done".
  useEffect(() => {
    const input = box.current!, done = () => {
      const typed = input.value === '' || !Number.isFinite(+input.value) ? null : Math.max(min, +input.value);
      input.value = String(typed ?? latest.current.value);
      latest.current.onSet(typed);
    };
    input.addEventListener('change', done);
    return () => input.removeEventListener('change', done);
  }, [min]);
  useEffect(() => { box.current!.value = String(value); }, [value]);
  return (
    <div className={css.number}>
      <label><span>{label}{was !== undefined && <> <small>Was {was}</small></>}</span><input ref={box} type="number" min={min} step="any" defaultValue={value} /></label>
      {back != null && <button type="button" onClick={() => onSet(null)}>Back to the average, {back}</button>}
    </div>
  );
}

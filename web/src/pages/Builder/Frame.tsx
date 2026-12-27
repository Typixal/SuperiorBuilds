import {useEffect, useRef, useState} from 'react';
import {Link, Navigate, Outlet, useLocation, useSearchParams} from 'react-router';
import {lists, useList} from '../../data/useList';
import type {Build, Catalog} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {ClassArt} from '../../ui/ClassArt';
import {Failed} from '../../ui/Failed';
import {Icon} from '../../ui/Icon';
import {Segmented} from '../../ui/Segmented';
import {Sheet} from '../../ui/Sheet';
import {Sprite} from '../../ui/Sprite';
import {ThemeButton} from '../../ui/ThemeButton';
import {useAccent} from '../../ui/tint';
import {useNarrow, useWide} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import {UNKNOWN, type FrameState} from './shared';
import css from './Frame.module.css';
import {ResultBar} from './ResultBar';
import {ResultsPanel, type Aim} from './ResultsPanel';
import type {PickKind} from './picks';
import {shelfOf} from './shelves';
import {STEPS, Steps} from './Steps';

/** Around every step: the menu at the left, the step in the middle, and the results at the bottom or at the right. */
export function Frame() {
  const {build: kept, trial, loading, error, retry, goOn, undo, redo, notSaved} = useBuild(), {pathname} = useLocation(), {advanced, setAdvanced, menu, setMenu, panel, setPanel} = usePrefs();
  const {list: classes = []} = useList(lists.classes), catalog = useList(lists.catalog);
  const step = Math.max(0, STEPS.findIndex(s => pathname.startsWith(`/build/${s.id}`))), {id, ...about} = STEPS[step]!, last = useRef(id);
  const browsing = pathname.match(/^\/build\/(gear|spells|passives)\/browse/)?.[1] as 'gear' | PickKind | undefined, [params] = useSearchParams(), narrow = useNarrow(), wide = useWide(), folded = !narrow && !menu, full = wide && panel;
  const [looked, setLooked] = useState({build: '', at: 0}), [listing, setListing] = useState(false), [aim, setAim] = useState<Aim | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const build = trial?.build ?? kept, at = build && looked.build === build.id && looked.at < build.classes.length ? looked.at : 0;
  const card = classes.find(c => c.id === build?.classes[at]?.id), shelf = browsing && build ? shelfOf(build, browsing, params.get('slot')) : null;
  const {name, text} = shelf ?? about, Title = shelf && narrow ? 'h1' : 'h2';

  useTitle(build ? `${name}: ${build.name}` : name);
  useAccent(card?.color);
  // What is on trial stays on trial in the other steps.
  useEffect(() => {
    if (last.current !== id) goOn();
    last.current = id;
  }, [id, goOn]);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase(), on = event.target as HTMLElement;
      if (!(event.ctrlKey || event.metaKey) || event.altKey || (key !== 'z' && key !== 'y') || on.closest('input:not([type=checkbox]), textarea, dialog')) return;
      event.preventDefault();
      if (key === 'y' || event.shiftKey) redo();
      else undo();
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, [undo, redo]);

  if (!build) return loading ? <p role="status" className={css.wait}>Opening your build</p>
    : error ? <div className={css.wait}><Failed error={error} retry={retry} /></div> : <Navigate to="/build/start" replace />;

  const look = (n: number) => setLooked({build: build.id, at: n}), next = STEPS[step + 1];
  /** Runs what takes a button away, and moves the focus to the one that takes its place. */
  const swap = (run: () => void, to: string) => { run(); setTimeout(() => frame.current?.querySelector<HTMLElement>(to)?.focus()); };
  const fold = (on: boolean) => swap(() => setMenu(on), '[data-menu]');
  const pills = (
    <div role="group" aria-label="Class to look at" className={css.classes}>
      {build.classes.map((pick, n) => <button key={n} type="button" aria-pressed={n === at} onClick={() => look(n)}>{classes.find(c => c.id === pick.id)?.name ?? UNKNOWN}</button>)}
    </div>
  );
  return (
    <div ref={frame} className={[css.frame, shelf && css.browsing, folded && css.folded, full && css.full].filter(Boolean).join(' ')}>
      <div className={css.work}>
        {folded ? (
          <section aria-label="Build" className={css.rail}>
            <button type="button" data-menu="" aria-label="Open the menu" title="Open the menu" aria-expanded={false} onClick={() => fold(true)}><Icon name="menu" size={20} /></button>
            <Steps build={build} at={step} folded />
            <History />
          </section>
        ) : (
          <section aria-label="Build" className={css.build}>
            <button type="button" data-menu="" className={css.fold} aria-expanded onClick={() => fold(false)}><Icon name="menu" size={20} />Fold the menu away</button>
            <div className={css.hero}>
              <div className={css.art}><ClassArt icons={card?.icons ?? []} line={false} /></div>
              <div className={css.top}>
                <Name build={build} />
                <span className={css.tools}><Link to="/search" aria-label="Search"><Icon name="search" /></Link><ThemeButton /></span>
              </div>
              <div className={css.who}>{pills}<span className={css.narrow}><History /></span></div>
            </div>
            <div className={css.wide}><Steps build={build} at={step} /></div>
            <Glance build={build} at={at} catalog={catalog.list} />
          </section>
        )}

        <div className={css.step}>
          <div className={css.head}>
            {shelf && <Link to={shelf.back.to} className={css.back}><Icon name="back" size={18} />Back to {shelf.back.name}</Link>}
            <div className={css.title}><Title className="wide">{name}</Title><p>{text}</p></div>
            {folded && <div className={css.brief}><Name build={build} />{pills}</div>}
            {!shelf && <button type="button" className={css.jump} onClick={() => setListing(true)}><b className="wide">{name}<Icon name="down" size={16} /></b><span>Step {step + 1} of {STEPS.length}</span></button>}
            {!folded && <span className={css.wide}><History /></span>}
            <Segmented label="Builder mode" value={advanced ? 'advanced' : 'simple'} onChange={mode => { setAim(null); setAdvanced(mode === 'advanced'); }} options={[{value: 'simple', name: 'Simple'}, {value: 'advanced', name: 'Advanced'}]} />
            <Link to="/build/review" className={css.share}>Share</Link>
            {next && !shelf && <Link to={`/build/${next.id}`} className={css.next}>Next</Link>}
          </div>
          {notSaved && <p role="status" className={css.warn}>{notSaved}</p>}
          {catalog.error && <Failed error={catalog.error} retry={catalog.retry} />}
          <Outlet context={{build, classes, catalog: catalog.list, at, look} satisfies FrameState} />
        </div>
        {full && <section aria-label="Results" className={css.results}><ResultsPanel aim={aim} onHide={() => { setAim(null); swap(() => setPanel(false), '[data-results]'); }} /></section>}
      </div>
      {!full && <ResultBar slim={shelf !== null} onOpen={setAim} />}
      {listing && <Sheet title="Steps" onClose={() => setListing(false)}><Steps build={build} at={step} onPick={() => setListing(false)} /></Sheet>}
    </div>
  );
}

/** The name of the build, and the way to change it. */
function Name({build}: {build: Build}) {
  const {change} = useBuild(), [text, setText] = useState<string | null>(null), button = useRef<HTMLButtonElement>(null);
  const editing = useRef(false);
  function done(save: boolean, back = true) {
    // Taking the field away also makes it lose the focus, which must not save what Escape threw away.
    if (!editing.current) return;
    editing.current = false;
    const name = text?.trim();
    if (save && name) change(b => { b.name = name; });
    setText(null);
    if (back) setTimeout(() => button.current?.focus());
  }
  return (
    <div className={css.name}>
      <h1 className={text === null ? 'wide' : 'sr'} title={build.name}>{build.name || 'No name'}</h1>
      {text === null
        ? <button ref={button} type="button" aria-label="Rename" title="Rename" onClick={() => { editing.current = true; setText(build.name); }}><Icon name="edit" size={17} /></button>
        : <input aria-label="Build name" maxLength={80} autoFocus value={text} onFocus={event => event.target.select()} onChange={event => setText(event.target.value)} onBlur={() => done(true, false)}
          onKeyDown={event => { if (event.key === 'Enter') done(true); else if (event.key === 'Escape') done(false); }} />}
    </div>
  );
}

function History() {
  const {canUndo, canRedo, undo, redo} = useBuild();
  return (
    <span className={css.history}>
      <button type="button" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Icon name="undo" size={20} /></button>
      <button type="button" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}><Icon name="redo" size={20} /></button>
    </span>
  );
}

const SHOWN = 6;
/** The highest skills of the class that is looked at, and the spells. */
function Glance({build, at, catalog}: {build: Build; at: number; catalog?: Catalog}) {
  const pick = build.classes[at], known = catalog?.classes.find(c => c.id === pick?.id)?.skills ?? [];
  const skills = Object.entries(pick?.skills ?? {}).filter(([, rank]) => rank).sort((a, b) => b[1] - a[1]).slice(0, SHOWN);
  const spells = build.spells.map(s => catalog?.spells.find(k => k.id === s.id)).filter(s => s !== undefined).slice(0, SHOWN * 2);
  if (!catalog || !(skills.length || spells.length)) return null;
  return (
    <div className={css.glance}>
      {skills.length > 0 && <><h2>Skills</h2><ul>{skills.map(([name, rank]) => <li key={name} title={`${name}, rank ${rank}`}><Sprite icon={known.find(s => s.name === name)?.icon ?? null} name={name} size="fill" bare alone /><span><span className="sr">Rank </span>{rank}</span></li>)}</ul></>}
      {spells.length > 0 && <><h2>Spells</h2><ul>{spells.map((s, n) => <li key={n} title={s.name}><Sprite icon={s.icon} name={s.name} size="fill" bare alone /></li>)}</ul></>}
    </div>
  );
}


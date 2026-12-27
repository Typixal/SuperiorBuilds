import {useEffect, useRef, useState} from 'react';
import {useSearchParams} from 'react-router';
import type {BuildKind} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {BuildCard} from '../../ui/BuildCard';
import {Button} from '../../ui/Button';
import {Chip, Chips} from '../../ui/Chip';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Select} from '../../ui/Select';
import {useAccent} from '../../ui/tint';
import {useNarrow} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import css from './Builds.module.css';
import {COSTS, KINDS, readFilters, sift, SORTS, STYLES} from './filters';
import {GuideNote} from './GuideNote';

const STEP = 12, FIRST_ON_PHONES = 8, WRITE_AFTER = 200;
const named = (list: Record<string, {name: string}>) => Object.entries(list).map(([value, {name}]) => ({value, name}));

/** All ready builds. The address holds the filters and how many show, so that the way back leads to the same place. */
export function Builds() {
  useTitle('Builds');
  const {list: builds, error, retry} = useList(lists.builds), {list: classes = [], error: noClasses, retry: again} = useList(lists.classes);
  const [params, setParams] = useSearchParams(), narrow = useNarrow(), asked = params.get('q') ?? '';
  // The box answers at once. The address follows a moment later, because browsers limit how often it may change.
  const [text, setText] = useState(asked), written = useRef(asked), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (asked === written.current) return;
    clearTimeout(timer.current);
    written.current = asked;
    setText(asked);
  }, [asked]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const filters = {...readFilters(params, classes), q: text};
  useAccent(classes.find(c => c.id === filters.class)?.color);
  /** Another filter starts the list from its beginning. */
  const set = (name: string, value: string) => setParams(now => {
    if (value) now.set(name, value);
    else now.delete(name);
    if (name !== 'show') now.delete('show');
    return now;
  }, {replace: true, preventScrollReset: true});
  // For the timer, which would otherwise write the filters as they were when it started.
  const latest = useRef(set);
  useEffect(() => { latest.current = set; });
  function type(next: string) {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      written.current = next.trim() ? next : '';
      latest.current('q', written.current);
    }, WRITE_AFTER);
  }
  function clear() {
    clearTimeout(timer.current);
    written.current = '';
    setText('');
    setParams({}, {replace: true, preventScrollReset: true});
  }

  const {list, counts} = sift(builds ?? [], classes, filters), has = (kind: BuildKind) => builds?.some(b => b.kind === kind);
  const show = Math.max(Math.floor(Number(params.get('show')) || 0), narrow ? FIRST_ON_PHONES : STEP), rest = list.length - show;
  return (
    <div className={css.page}>
      <div className={css.top}>
        <h1 className="wide">Builds</h1>
        <p>{builds ? `${builds.length} ready builds. ` : ''}Open one to read it, then change anything.</p>
      </div>
      {(error || noClasses) && <Failed error={(error || noClasses)!} retry={() => { if (error) retry(); if (noClasses) again(); }} />}
      {builds && classes.length > 0 && <>
        <div className={css.tools}>
          <Field search label="Name, class or effect" placeholder="Name, class or effect" value={text} onChange={type} />
          <Select label="Class" value={filters.class} onChange={value => set('class', value)} options={[{value: '', name: 'Any class'}, ...classes.map(c => ({value: c.id, name: c.name})).sort((a, b) => a.name.localeCompare(b.name))]} />
          <Select label="Playstyle" value={filters.style} onChange={value => set('style', value)} options={[{value: '', name: 'Any playstyle'}, ...STYLES.map(name => ({value: name, name}))]} />
          <Select label="Class points" value={filters.cost} onChange={value => set('cost', value)} options={[{value: '', name: 'Any cost'}, ...named(COSTS)]} />
          <Select label="Sort by" value={filters.sort} onChange={value => set('sort', value)} options={[{value: '', name: 'Featured'}, ...named(SORTS)]} />
        </div>
        <Chips label="Kind of build">
          <Chip on={!filters.kind} count={counts.all} onClick={() => set('kind', '')}>All builds</Chip>
          {(Object.keys(KINDS) as BuildKind[]).filter(has).map(kind => <Chip key={kind} on={filters.kind === kind} count={counts[kind]} onClick={() => set('kind', kind)}>{KINDS[kind][0]}</Chip>)}
        </Chips>
        {filters.kind === 'guide' && <GuideNote />}
        <p role="status" className={css.count}>{list.length} build{list.length === 1 ? '' : 's'}</p>
        {list.length ? <section aria-label="Ready builds" className={css.cards}>{list.slice(0, show).map(b => <BuildCard key={b.slug} build={b} classes={classes} kind={KINDS[b.kind][1]} />)}</section>
          : <Empty text="No build fits all of that."><Button onClick={clear}>Clear the filters</Button></Empty>}
        {rest > 0 && <div className={css.more}><Button onClick={() => set('show', String(show + STEP))}>Show {Math.min(STEP, rest)} more</Button></div>}
      </>}
    </div>
  );
}

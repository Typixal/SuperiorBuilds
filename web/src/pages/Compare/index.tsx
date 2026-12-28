import {useEffect, useId, useState} from 'react';
import {Link, useSearchParams} from 'react-router';
import {classLine} from '../../data/names';
import type {ClassCard} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {readyBuild} from '../../engine/client';
import type {Build} from '../../engine/types';
import {answer, readSaved, savedBuilds, savedNames, useBuild} from '../../state/build';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Select} from '../../ui/Select';
import {Sprite} from '../../ui/Sprite';
import {tint, useAccent} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import {Choose, type Option} from '../Builder/Choose';
import css from './Compare.module.css';
import {compareRows, type CompareRow, type Side} from './compare';

const SAVED = 'saved-', words = (error: unknown) => error instanceof Error ? error.message : String(error);

/** The open build next to a saved or a ready one, both against the same target. The address says which: `saved-` and an id, or a ready build. */
export function Compare() {
  useTitle('Compare two builds');
  const {build: kept, trial, loading, adjust} = useBuild(), mine = trial?.build ?? kept, [params, setParams] = useSearchParams(), asked = params.get('with') ?? '';
  const {list: classes = []} = useList(lists.classes), {list: builds, error: noBuilds, retry: buildsAgain} = useList(lists.builds), {list: catalog, error: noCatalog, retry: catalogAgain} = useList(lists.catalog);
  const [other, setOther] = useState<{of: string; build: Build} | null>(null), [sides, setSides] = useState<{of: string; mine: Build; a: Side; b: Side} | null>(null);
  const [gone, setGone] = useState(''), [error, setError] = useState(''), [again, setAgain] = useState(0), [choosing, setChoosing] = useState(false);
  useAccent(classes.find(c => c.id === mine?.classes[0]?.id)?.color);

  useEffect(() => {
    setGone('');
    if (!asked || (!asked.startsWith(SAVED) && !builds)) return;
    let here = true;
    const ready = builds?.find(b => b.slug === asked);
    void (async () => {
      try {
        if (!asked.startsWith(SAVED) && !ready) throw Error('That build is no longer there.');
        const build = ready ? {...await readyBuild(ready.n), name: ready.name} : await readSaved(asked.slice(SAVED.length));
        if (here) setOther({of: asked, build});
      } catch (failure) {
        if (here) setGone(words(failure));
      }
    })();
    return () => { here = false; };
  }, [asked, builds]);
  useEffect(() => {
    if (!mine || other?.of !== asked) return;
    let here = true;
    setError('');
    const same = {...other.build, target: mine.target};
    Promise.all([answer(mine), answer(same)]).then(([a, b]) => here && setSides({of: asked, mine, a: {build: mine, result: a}, b: {build: same, result: b}}), failure => here && setError(words(failure)));
    return () => { here = false; };
  }, [mine, other, asked, again]);

  const shown = sides?.of === asked && !gone ? sides : null, targets = catalog?.targets ?? [], at = targets.findIndex(t => mine && t.name === mine.target.name && t.health === mine.target.health && t.armor === mine.target.armor && t.count === mine.target.count);
  const failed = noBuilds ?? noCatalog ?? (error || null);
  return (
    <div className={css.page}>
      <div className={css.top}>
        {mine && <Link to="/build/review" className={css.back}><Icon name="back" size={18} />Back to your build</Link>}
        <h1 className="wide">Compare two builds</h1><p>Your open build next to another one, both against the same target.</p>
      </div>
      {!mine ? loading ? <p role="status" className={css.quiet}>Opening your build</p> : <Empty text="No build is open to compare."><Button kind="main" to="/build/start">Start a build</Button></Empty> : <>
        <div className={css.tools}>
          <Button kind={shown ? 'second' : 'main'} onClick={() => setChoosing(true)}>{shown ? 'Compare with another' : 'Choose a build'}</Button>
          {catalog && <div className={css.target}><Select named label="Target" value={String(at)} onChange={value => { const target = targets[+value]; if (target) adjust(b => { b.target = {...target}; }); }}
            options={[...targets.map((t, n) => ({value: String(n), name: t.armor ? `${t.name}, ${t.armor} armor` : t.name})), ...(at < 0 ? [{value: '-1', name: 'Custom target'}] : [])]} /></div>}
        </div>
        {failed && <Failed error={failed} retry={() => { if (noBuilds) buildsAgain(); if (noCatalog) catalogAgain(); setAgain(again + 1); }} />}
        {gone ? <Empty text={gone} /> : !asked ? <Empty text="Pick one of your saved builds or a ready build." /> : shown && catalog ? <Table groups={compareRows(catalog, shown.a, shown.b)} sides={[shown.a, shown.b]} kinds={['Your open build', asked.startsWith(SAVED) ? 'Your saved build' : 'Ready build']} classes={classes} old={shown.mine !== mine} />
          : !failed && <p role="status" className={css.quiet}>Working out both builds</p>}
      </>}
      {choosing && mine && <Pick mine={mine.id} classes={classes} onClose={() => setChoosing(false)} onPick={id => { setChoosing(false); setParams({with: id}, {replace: true, preventScrollReset: true}); }} />}
    </div>
  );
}

/** The own builds first, then the ready ones. */
function Pick({mine, classes, onPick, onClose}: {mine: string; classes: ClassCard[]; onPick: (id: string) => void; onClose: () => void}) {
  const {list: ready = []} = useList(lists.builds), [dps, setDps] = useState<Record<string, number | null | undefined>>({});
  useEffect(() => {
    let here = true;
    void savedBuilds().then(({builds}) => here && setDps(Object.fromEntries(builds.map(b => [b.id, b.damaged ? null : b.dps]))));
    return () => { here = false; };
  }, []);
  const saved = savedNames().filter(b => b.id !== mine).map(({id, name}): Option => ({id: SAVED + id, name: name || 'No name', text: `Your build${dps[id] == null ? '' : `, ${num(dps[id])} DPS`}`}));
  return <Choose title="Compare with" find="Name or class" asGiven options={[...saved, ...ready.map((b): Option => ({id: b.slug, name: b.name, text: `${classLine(b.classes, classes)}, ${num(b.dps)} DPS`}))]} onPick={onPick} onClose={onClose} />;
}

function Table({groups, sides, kinds, classes, old}: {groups: ReturnType<typeof compareRows>; sides: [Side, Side]; kinds: [string, string]; classes: ClassCard[]; /** The numbers are for the build before its last change. */ old: boolean}) {
  const id = useId();
  // On phones the rows are no table to the browser, so the roles are written out.
  return (
    <table role="table" aria-label="Both builds" className={css.table} data-old={old || undefined}>
      <thead role="rowgroup">
        <tr role="row">
          <th role="columnheader" scope="col" />
          {sides.map(({build}, n) => {
            const main = classes.find(c => c.id === build.classes[0]?.id);
            return <th key={n} role="columnheader" scope="col" {...tint(main?.color)}><div><Sprite icon={main?.icons[1] ?? null} name={main?.name ?? build.name} size={44} /><span><b>{build.name || 'No name'}</b> <span>{kinds[n]}</span></span></div></th>;
          })}
        </tr>
      </thead>
      {groups.map(({title, rows}, n) => (
        <tbody key={title} role="rowgroup" aria-labelledby={`${id}${n}`}>
          <tr role="presentation"><td role="presentation" colSpan={3} className={css.title}><h2 id={`${id}${n}`}>{title}</h2></td></tr>
          {rows.map(row => <tr key={row.name} role="row"><th role="rowheader" scope="row">{row.name}</th><Value row={row} side="a" /><Value row={row} side="b" /></tr>)}
        </tbody>
      ))}
    </table>
  );
}
function Value({row, side}: {row: CompareRow; side: 'a' | 'b'}) {
  const lines = row[side].split('\n'), better = row.better === side;
  return (
    <td role="cell" className={better ? css.better : undefined}>
      {lines.length > 1 ? <ul>{lines.map(line => <li key={line}>{line}</li>)}</ul> : better ? <span>{lines[0]} <Icon name="check" size={16} /><span className="sr">better</span></span> : lines[0]}
    </td>
  );
}

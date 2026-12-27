import {useEffect, useRef, useState} from 'react';
import {classLine, partsLine} from '../../data/names';
import {lists, useList} from '../../data/useList';
import {evaluate, exportBuild, importBuild, readyBuild} from '../../engine/client';
import type {Build} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {num} from '../../ui/number';
import {PairArt} from '../../ui/PairArt';
import {useAccent} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import {Back} from './Back';
import css from './Import.module.css';

type Found = {build: Build; skipped: string[]; /** Null if the engine cannot work it out. */ dps?: number | null};

/** Reads a build code and shows what is in it before it opens. */
export function Import() {
  useTitle('Import a build');
  const {list: classes = []} = useList(lists.classes), {open} = useBuild(), opening = useOpen(), example = useOpen();
  const [text, setText] = useState(''), [found, setFound] = useState<Found | null>(null), [problem, setProblem] = useState<string | null>(null), box = useRef<HTMLTextAreaElement>(null);
  const empty = !text.trim();

  useEffect(() => {
    setFound(null);
    setProblem(null);
    if (empty) return;
    let newest = true;
    const timer = setTimeout(async () => {
      try {
        const read = await importBuild(text);
        if (!newest) return;
        setFound(read);
        const dps = await evaluate(read.build).then(r => r.report.dps, () => null);
        if (newest) setFound({...read, dps});
      } catch (error) {
        if (newest) setProblem(error instanceof Error ? error.message : String(error));
      }
    }, 150);
    return () => { newest = false; clearTimeout(timer); };
  }, [text, empty]);

  const ids = found?.build.classes.map(c => c.id) ?? [];
  useAccent(classes.find(c => c.id === ids[0])?.color);
  return (
    <div className={css.page}>
      <Back title="Import a build">Paste a build code or the whole Discord message.</Back>
      <div className={css.paste}>
        <label><b>Build code or Discord message</b><textarea ref={box} rows={12} placeholder="SB1-…" spellCheck={false} autoComplete="off" value={text} onChange={event => setText(event.target.value)} /></label>
        {empty ? <Button kind="quiet" disabled={example.busy} onClick={() => void example.run(async () => (await exportBuild(await readyBuild(0))).code, setText)}>Try an example code</Button>
          : <Button kind="quiet" onClick={() => { setText(''); box.current!.focus(); }}>Clear</Button>}
      </div>
      <section aria-label="Result" aria-live="polite">
        {found ? (
          <div className={css.found}>
            <PairArt ids={ids} classes={classes} />
            <div className={css.about}>
              <div><span>Found this build</span><h2 className="wide">{found.build.name || 'No name'}</h2><p>{classLine(ids, classes)}</p></div>
              <div className={css.dps}><b className="wide">{found.dps === undefined ? ' ' : found.dps === null ? '?' : num(found.dps)}</b><span>DPS</span></div>
            </div>
            <p>{partsLine(found.build)} It opens as a new build, so your saved ones stay as they are.</p>
            {found.skipped.length > 0 && <div className={css.skipped}><h3>Left out</h3><ul>{found.skipped.map((what, n) => <li key={n}>{what}</li>)}</ul></div>}
            <Button kind="main" wide onClick={() => void opening.run(() => found.build, open, '/build/review')}>Open build</Button>
          </div>
        ) : problem ?? example.error ? <div className={css.panel}><h2 className={css.bad}>That did not work</h2><p>{problem ?? example.error}</p></div>
          : empty && <div className={css.panel}><h2>Your build shows up here</h2><p>You see its classes and damage before you open it.</p></div>}
      </section>
    </div>
  );
}

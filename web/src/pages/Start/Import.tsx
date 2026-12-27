import {useEffect, useRef, useState} from 'react';
import {lists, useList} from '../../data/useList';
import {evaluate, exportBuild, importBuild, readyBuild} from '../../engine/client';
import {useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {useAccent} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import {Back} from './Back';
import {Found, type FoundBuild} from './Found';
import css from './Import.module.css';

/** Reads a build code and shows what is in it before it opens. */
export function Import() {
  useTitle('Import a build');
  const {list: classes = []} = useList(lists.classes), {open} = useBuild(), opening = useOpen(), example = useOpen();
  const [text, setText] = useState(''), [found, setFound] = useState<FoundBuild | null>(null), [problem, setProblem] = useState<string | null>(null), box = useRef<HTMLTextAreaElement>(null);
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
          <Found found={found} classes={classes} over="Found this build" open="Open build" onOpen={() => void opening.run(() => found.build, open, '/build/review')} />
        ) : problem ?? example.error ? <div className={css.panel}><h2 className={css.bad}>That did not work</h2><p>{problem ?? example.error}</p></div>
          : empty && <div className={css.panel}><h2>Your build shows up here</h2><p>You see its classes and damage before you open it.</p></div>}
      </section>
    </div>
  );
}

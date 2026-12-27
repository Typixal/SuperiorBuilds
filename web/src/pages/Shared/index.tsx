import {useEffect, useState} from 'react';
import {useLocation} from 'react-router';
import type {BuildSheet} from '../../data/load';
import {sheetOf} from '../../data/sheet';
import {lists, useList} from '../../data/useList';
import {evaluate, getCatalog, importBuild} from '../../engine/client';
import {useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {useAccent} from '../../ui/tint';
import {Bare} from '../Build';
import {Actions} from '../Build/Actions';
import css from '../Build/Build.module.css';
import {BuildPage} from '../Build/BuildPage';
import {Found, type FoundBuild} from '../Start/Found';

const OVER = 'Someone sent you this build', OPEN = 'Make my own copy';

/** The build in the address, as someone sent it. The part after `#` never reaches a server. */
export function Shared() {
  const {hash} = useLocation(), {list: classes = []} = useList(lists.classes), {open} = useBuild(), opening = useOpen();
  /** Without a sheet the engine could not work the build out. It can still be copied. */
  const [found, setFound] = useState<FoundBuild & {of: string; sheet?: BuildSheet} | null>(null), [problem, setProblem] = useState('');
  useEffect(() => {
    let newest = true;
    setProblem(hash.length > 1 ? '' : 'This address has no build in it.');
    if (hash.length > 1) void (async () => {
      try {
        const read = await importBuild(hash.slice(1)), sheet = await Promise.all([getCatalog(), evaluate(read.build)]).then(([catalog, result]) => sheetOf(catalog, read.build, result), () => undefined);
        if (newest) setFound({...read, dps: null, of: hash, sheet});
      } catch (error) {
        if (newest) setProblem(error instanceof Error ? error.message : String(error));
      }
    })();
    return () => { newest = false; };
  }, [hash]);

  const here = found?.of === hash && !problem ? found : null;
  useAccent(classes.find(c => c.id === here?.build.classes[0]?.id)?.color);
  if (problem) return <Bare title="Shared build"><Empty text={`${problem} The link may be cut off. Ask for it again, or paste the build code.`}><Button to="/build/start/import">Import a build</Button></Empty></Bare>;
  if (!here) return <Bare title="Shared build"><p role="status" className={css.quiet}>Opening the build</p></Bare>;
  const {build, skipped, sheet} = here, notes = build.notes.trim();
  if (!sheet) return <Bare title="Shared build"><Found found={here} classes={classes} over={OVER} open={OPEN} onOpen={() => void opening.run(() => build, open, '/build/review')} /></Bare>;
  return (
    <BuildPage key={hash} over={OVER} name={build.name || 'No name'} sheet={sheet} classes={classes} about={{title: 'Notes', lines: notes ? [notes] : []}}
      note={skipped.length > 0 && <section aria-label="Left out" className={css.skipped}><h2>Left out</h2><ul>{skipped.map((what, n) => <li key={n}>{what}</li>)}</ul></section>}>
      <Actions build={build} get={() => build} open={OPEN} to="/build/review" />
    </BuildPage>
  );
}

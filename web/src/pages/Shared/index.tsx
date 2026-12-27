import {useEffect, useState} from 'react';
import {useLocation} from 'react-router';
import {lists, useList} from '../../data/useList';
import {evaluate, importBuild} from '../../engine/client';
import {useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {useAccent} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import {Found, type FoundBuild} from '../Start/Found';
import css from './Shared.module.css';

/** The build in the address, as someone sent it. */
export function Shared() {
  useTitle('Shared build');
  const {hash} = useLocation(), {list: classes = []} = useList(lists.classes), {open} = useBuild(), opening = useOpen();
  const [found, setFound] = useState<FoundBuild | null>(null), [problem, setProblem] = useState('');
  useEffect(() => {
    let newest = true;
    setFound(null);
    setProblem(hash.length > 1 ? '' : 'This address has no build in it.');
    if (hash.length > 1) void (async () => {
      try {
        const read = await importBuild(hash.slice(1));
        if (!newest) return;
        setFound(read);
        const dps = await evaluate(read.build).then(r => r.report.dps, () => null);
        if (newest) setFound({...read, dps});
      } catch (error) {
        if (newest) setProblem(error instanceof Error ? error.message : String(error));
      }
    })();
    return () => { newest = false; };
  }, [hash]);

  useAccent(classes.find(c => c.id === found?.build.classes[0]?.id)?.color);
  return (
    <div className={css.page}>
      <h1 className="wide">Shared build</h1>
      {found ? <Found found={found} classes={classes} over="Someone sent you this build" open="Make my own copy" onOpen={() => void opening.run(() => found.build, open, '/build/review')} />
        : problem ? <Empty text={`${problem} The link may be cut off. Ask for it again, or paste the build code.`}><Button to="/build/start/import">Import a build</Button></Empty>
          : <p role="status" className={css.wait}>Opening the build</p>}
    </div>
  );
}

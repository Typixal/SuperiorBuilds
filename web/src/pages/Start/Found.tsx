import {classLine, partsLine} from '../../data/names';
import type {ClassCard} from '../../data/load';
import type {Build} from '../../engine/types';
import {Button} from '../../ui/Button';
import {num} from '../../ui/number';
import {PairArt} from '../../ui/PairArt';
import css from './Found.module.css';

export type FoundBuild = {build: Build; /** What this version of the pack data does not know. */ skipped: string[]; /** Missing until it is worked out, and null if the engine cannot. */ dps?: number | null};

/** A build that was read from a code, before it opens. */
export function Found({found: {build, skipped, dps}, classes, over, open, onOpen}: {found: FoundBuild; classes: ClassCard[]; over: string; open: string; onOpen: () => void}) {
  const ids = build.classes.map(c => c.id);
  return (
    <div className={css.found}>
      <PairArt ids={ids} classes={classes} />
      <div className={css.about}>
        <div><span>{over}</span><h2 className="wide">{build.name || 'No name'}</h2><p>{classLine(ids, classes)}</p></div>
        <div className={css.dps}><b className="wide">{dps === undefined ? ' ' : dps === null ? '?' : num(dps)}</b><span>DPS</span></div>
      </div>
      <p>{partsLine(build)} It opens as a new build, so your saved ones stay as they are.</p>
      {skipped.length > 0 && <div className={css.skipped}><h3>Left out</h3><ul>{skipped.map((what, n) => <li key={n}>{what}</li>)}</ul></div>}
      <Button kind="main" wide onClick={onOpen}>{open}</Button>
    </div>
  );
}

import {useEffect, useState} from 'react';
import {Link} from 'react-router';
import type {ClassCard} from '../../data/load';
import {classLine} from '../../data/names';
import {openSaved, savedBuilds, savedNames} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {ClassArt} from '../../ui/ClassArt';
import {num} from '../../ui/number';
import {Section} from '.';
import css from './Home.module.css';

const FIRST = 6;

/** The saved builds. Nothing at all if there are none. */
export function YourBuilds({classes}: {classes: ClassCard[]}) {
  // The names are here at once. The damage follows when the engine has worked it out.
  const [builds, setBuilds] = useState(savedNames), [dps, setDps] = useState<Record<string, number | null>>({}), [message, setMessage] = useState<string | null>(null);
  const [all, setAll] = useState(false), {busy, error, run} = useOpen();
  useEffect(() => {
    let here = true;
    void savedBuilds().then(found => {
      if (!here) return;
      setMessage(found.message);
      setDps(Object.fromEntries(found.builds.map(b => [b.id, b.damaged ? null : b.dps])));
      setBuilds(savedNames());
    });
    return () => { here = false; };
  }, []);
  if (!builds.length && !message) return null;
  const note = error ?? message;
  return (
    <Section title="Your builds" className={css.mine} aside={<span className={css.where}>Saved in this browser only. <Link to="/my-builds">Manage and back up</Link></span>}>
      {note && <p role="status" className={css.note}>{note}</p>}
      <div className={css.saved}>
        {builds.slice(0, all ? undefined : FIRST).map(b => (
          <button key={b.id} type="button" disabled={busy} onClick={() => void run(() => openSaved(b.id), () => {}, '/build/gear')}>
            <span className={css.art}><ClassArt icons={classes.find(c => c.id === b.classes[0])?.icons ?? []} line={false} /></span>
            <span className={css.text}><b>{b.name}</b><span>{classLine(b.classes, classes)}</span></span>
            <span className={css.number}><b>{b.id in dps ? (dps[b.id] === null ? '?' : num(dps[b.id]!)) : ' '}</b><span>DPS</span></span>
          </button>
        ))}
      </div>
      {!all && builds.length > FIRST && <div><Button onClick={() => setAll(true)}>Show all {builds.length}</Button></div>}
    </Section>
  );
}

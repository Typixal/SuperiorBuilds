import {useState, type ReactNode} from 'react';
import {Link} from 'react-router';
import type {ReadyBuild} from '../../data/load';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {WITHOUT} from '../Builder/choices';
import {useTerms} from '../../ui/useTerms';
import css from './Details.module.css';
import type {Entry} from './entries';
import type {Worth} from './worth';

const FIRST = 4;

type Props = {
  entry: Entry;
  /** Without it, what is around the details names the entry. */
  titled: boolean;
  worth?: Worth;
  /** The name of the open build. */
  on: string;
  waiting: boolean;
  /** The ready builds that use it. */
  builds: ReadyBuild[];
  /** Its id, if it is a skill of a class. */
  skill?: string;
  error: string | null;
  add: ReactNode; compare: ReactNode;
};

/** All that is known about one entry. */
export function Details({entry, titled, worth, on, waiting, builds, skill, error, add, compare}: Props) {
  const {name, icon, sub, facts, text, lists, code} = entry, [all, setAll] = useState(''), shown = all === entry.id ? builds : builds.slice(0, FIRST), [classId, skillName] = skill?.split('|') ?? [];
  const say = useTerms()(), without = worth?.none && WITHOUT[worth.none];
  return (
    <div className={css.details}>
      {titled && <div className={css.title}><Sprite icon={icon} name={name} size={80} /><div><h2 className="wide">{name}</h2><span>{sub}</span></div></div>}
      {waiting ? <p className={css.quiet}>Trying it on {on}</p> : worth?.worn ? <p className={css.worn}>Already in {on}</p>
        : worth?.gain !== undefined ? <p className={css.gain}><b className="wide"><Gain value={worth.gain} /></b> DPS on {on}</p> : without && <p className={css.quiet}>{without}</p>}
      {!worth?.worn && worth?.doubt && <p className={css.doubt}><b>{worth.doubt.title}</b> {worth.doubt.text}</p>}
      {!worth?.worn && worth?.warning && <p className={css.doubt}>{worth.warning}</p>}
      <div className={css.acts}>{add}{compare}</div>
      {error && <p role="alert" className={css.error}>{error}</p>}
      {facts.length > 0 && <dl className={css.facts}>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {text.map((part, n) => Array.isArray(part) ? <ul key={n} className={css.points}>{part.map(point => <li key={point}>{say(point)}</li>)}</ul> : <p key={n}>{say(part)}</p>)}
      {code && <code>{code}</code>}
      {lists.map(({title, lines, fold}, n) => {
        const list = <ul className={title === 'How to get it' ? `${css.lines} ${css.quiet}` : css.lines}>{lines.map(line => <li key={line}>{line}</li>)}</ul>;
        return fold ? <details key={`${entry.id} ${n}`}><summary>{title}</summary>{list}</details> : <div key={n}>{title && <h3>{title}</h3>}{list}</div>;
      })}
      {classId && <Link to={`/classes/${classId}?${new URLSearchParams({skill: skillName!})}`} className={css.more}>On the page of {entry.groups[0]}</Link>}
      {builds.length > 0 && (
        <div>
          <h3>Used in {builds.length === 1 ? '1 ready build' : `${builds.length} ready builds`}</h3>
          <ul className={css.builds}>{shown.map(b => <li key={b.slug}><Link to={`/builds/${b.slug}`}><span>{b.name}</span> <b>{num(b.dps)}<span className="sr"> DPS</span></b></Link></li>)}</ul>
          {builds.length > shown.length && <button type="button" className={css.more} onClick={() => setAll(entry.id)}>Show all {builds.length}</button>}
        </div>
      )}
    </div>
  );
}

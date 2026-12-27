import {Link} from 'react-router';
import type {EntryType} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {Failed} from '../../ui/Failed';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {useNarrow} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import css from './Database.module.css';
import {TYPES} from './entries';

/** The kinds of things there are to look up. */
export function Database() {
  useTitle('Database');
  const {list: start, error, retry} = useList(lists.start), narrow = useNarrow();
  return (
    <div className={css.page}>
      <div className={css.top}>
        <h1 className="wide">Database</h1>
        <p>Everything in the pack, and what it adds to your build.</p>
      </div>
      <Link to="/search" className={css.search}><Icon name="search" size={22} />{narrow ? 'Search everything' : 'Search everything by name, school, class or mod'}</Link>
      {error && <Failed error={error} retry={retry} />}
      <div className={css.kinds}>
        {(Object.keys(TYPES) as EntryType[]).map(type => (
          <Link key={type} to={`/database/${type}`}>
            <span className={css.head}><Sprite icon={start?.pictures[type] ?? null} name={TYPES[type].name} size={narrow ? 46 : 56} /> <b className="wide">{start ? num(start.counts[type]) : ' '}</b></span>
            {' '}<span className={css.about}><b>{TYPES[type].name}</b> <span>{TYPES[type].text}</span></span>
          </Link>
        ))}
      </div>
    </div>
  );
}

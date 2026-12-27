import {Link} from 'react-router';
import type {ClassCard, ClassNumbers} from '../../data/load';
import {rangeOf, wordOf} from '../../data/ratings';
import {Chip, Chips} from '../../ui/Chip';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {tint} from '../../ui/tint';
import css from './Compare.module.css';
import {RATINGS, scoreOf, SORTS} from './filters';

type Props = {list: ClassCard[]; numbers: ClassNumbers; sort: string; onSort: (sort: string) => void};

const Bar = ({score}: {score: number}) => <span aria-hidden="true" className={css.bar}><span style={{width: `${score * 20}%`}} /></span>;

/** All classes in a table. Pressing the name of a rating sorts by it. */
export function Compare({list, numbers, sort, onSort}: Props) {
  return (
    <div className={css.box}>
      <table className={css.table}>
        <colgroup><col className={css.pic} /><col className={css.name} /><col className={css.dps} />{RATINGS.map(name => <col key={name} />)}<col className={css.range} /></colgroup>
        <thead>
          <tr>
            <th scope="col" colSpan={2}>Class</th>
            {/* The score for damage comes from the DPS, so both sort the same way. */}
            <th scope="col"><button type="button" onClick={() => onSort('damage')}>DPS</button></th>
            {RATINGS.map(name => {
              const key = name.toLowerCase();
              return <th key={name} scope="col" aria-sort={key === sort ? 'descending' : undefined}><button type="button" onClick={() => onSort(key)}>{name}</button></th>;
            })}
            <th scope="col">Range</th>
          </tr>
        </thead>
        <tbody>
          {list.map(c => (
            <tr key={c.id} {...tint(c.color)}>
              <td><Sprite icon={c.icons[1] ?? null} name={c.name} size={44} bare /></td>
              <th scope="row"><Link to={`/classes/${c.id}`}><b>{c.name}</b> <span>{c.role}</span></Link></th>
              <td className={css.sum}>{num(numbers.classes[c.id]!.dps)}</td>
              {RATINGS.map(name => {
                const score = scoreOf(numbers, c.id, name);
                return <td key={name}><span className={css.score}>{score}</span><Bar score={score} /></td>;
              })}
              <td>{rangeOf(c.tags).replace('Melee and ranged', 'Both')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** For phones: one rating at a time. */
export function Bars({list, numbers, sort, onSort}: Props) {
  const rating = RATINGS.find(name => name === SORTS[sort]) ?? 'Damage';
  return (
    <>
      <Chips label="Compare by">{RATINGS.map(name => <Chip key={name} on={name === rating} onClick={() => onSort(name.toLowerCase())}>{name}</Chip>)}</Chips>
      <section aria-label="All classes" className={css.box}>
        {list.map(c => {
          const score = scoreOf(numbers, c.id, rating);
          return (
            <Link key={c.id} to={`/classes/${c.id}`} className={css.row} {...tint(c.color)}>
              <Sprite icon={c.icons[1] ?? null} name={c.name} size={44} bare />
              <span className={css.line}><span><b>{c.name}</b> <span>{rating === 'Damage' ? `${num(numbers.classes[c.id]!.dps)} DPS` : `${wordOf(score)}, ${score} of 5`}</span></span><Bar score={score} /></span>
            </Link>
          );
        })}
      </section>
    </>
  );
}

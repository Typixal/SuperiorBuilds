import type {ClassCard as Listed, ClassNumbers} from '../../data/load';
import {andList, standing} from '../../data/ratings';
import {lists, useList} from '../../data/useList';
import {Button} from '../../ui/Button';
import {Card} from '../../ui/Card';
import {Chip, Chips} from '../../ui/Chip';
import {ClassArt} from '../../ui/ClassArt';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {num} from '../../ui/number';
import {Segmented} from '../../ui/Segmented';
import {Select} from '../../ui/Select';
import {useAddress} from '../../ui/useAddress';
import {useNarrow} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import {STYLES} from '../Builds/filters';
import css from './Classes.module.css';
import {Bars, Compare} from './Compare';
import {firstSort, readFilters, sift, SORTS} from './filters';

const SEARCH = 'Name, weapon or how it plays';

/** All classes, as cards or side by side. The address holds the filters. */
export function Classes() {
  useTitle('Classes');
  const {list: classes, error, retry} = useList(lists.classes), {list: numbers, error: noNumbers, retry: again} = useList(lists.numbers);
  const {params, text, type, set, clear} = useAddress(), narrow = useNarrow(), filters = {...readFilters(params), q: text}, {view, sort, style} = filters;
  const {list, counts} = sift(classes ?? [], numbers ?? {average: [], classes: {}}, filters), sortBy = (value: string) => set({sort: value === firstSort(view) ? '' : value});
  return (
    <div className={css.page}>
      <div className={css.top}>
        <h1 className="wide">Classes</h1>
        <p>How each one plays, how strong it is, and what every skill does.</p>
      </div>
      {(error || noNumbers) && <Failed error={(error || noNumbers)!} retry={() => { if (error) retry(); if (noNumbers) again(); }} />}
      {classes && numbers && <>
        <div className={css.tools}>
          <Field search label={SEARCH} placeholder={SEARCH} value={text} onChange={type} />
          {!narrow && <Select label="Sort by" value={sort} onChange={sortBy} options={Object.entries(SORTS).map(([value, name]) => ({value, name}))} />}
          <Segmented label="View" value={view} onChange={next => set({view: next === 'compare' ? next : '', sort: ''})} options={[{value: 'cards', name: 'Cards'}, {value: 'compare', name: 'Compare'}]} />
        </div>
        <Chips label="Playstyle">
          <Chip on={!style} count={counts.all} onClick={() => set({style: ''})}>Any playstyle</Chip>
          {STYLES.map(name => <Chip key={name} on={name === style} count={counts[name]} onClick={() => set({style: name})}>{name}</Chip>)}
        </Chips>
        <p role="status" className={css.count}>{list.length} class{list.length === 1 ? '' : 'es'}</p>
        {!list.length ? <Empty text="No class fits that."><Button onClick={() => clear(['view'])}>Clear the filters</Button></Empty>
          : view === 'cards' ? <section aria-label="All classes" className={css.cards}>{list.map(c => <ClassCard key={c.id} card={c} numbers={numbers} />)}</section>
            : narrow ? <Bars list={list} numbers={numbers} sort={sort} onSort={sortBy} /> : <Compare list={list} numbers={numbers} sort={sort} onSort={sortBy} />}
        <p className={css.foot}>Each class is rated on its own skills, in its ready build’s gear. The numbers come from the pack’s files, not from testing in game. DPS leaves out summons, healing and many other effects.</p>
      </>}
    </div>
  );
}

function ClassCard({card, numbers}: {card: Listed; numbers: ClassNumbers}) {
  const {dps, ratings} = numbers.classes[card.id]!, {best, lacks} = standing(ratings, card.tags);
  return (
    <Card to={`/classes/${card.id}`} color={card.color} top={<ClassArt icons={card.icons} />}>
      <span className={css.card}>
        <b className="wide">{card.name}</b> <span className={css.role}>{card.role}, {card.weapon}</span> <span className={css.pitch}>{card.pitch}</span>
        {card.lock && <> <span className={css.lock}>{card.lock}</span></>}
        {' '}<span className={css.sums}>
          <span><b>{num(dps)}</b> <i>DPS on its own</i></span>
          {best.length > 0 && <> <span><i>Best at</i> {andList(best)}</span></>}
          {lacks.length > 0 && <> <span><i>Little or no</i> {andList(lacks)}</span></>}
        </span>
      </span>
    </Card>
  );
}

import type {ClassCard} from '../data/load';
import {ClassArt} from './ClassArt';
import css from './PairArt.module.css';

/** Six pictures: three of the main class and three of the second. `fade` lets them run into the panel below. */
export function PairArt({ids, classes, fade = false}: {ids: string[]; classes: ClassCard[]; fade?: boolean}) {
  const known = ids.map(id => classes.find(c => c.id === id)).filter(c => c !== undefined);
  return (
    <span className={fade ? `${css.pair} ${css.fade}` : css.pair}>
      {[0, 1].map(n => <ClassArt key={n} icons={known[n]?.icons ?? []} line={false} />)}
    </span>
  );
}

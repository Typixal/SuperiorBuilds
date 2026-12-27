import type {ReactNode} from 'react';
import css from './Row.module.css';

type Props = {selected: boolean; onClick: () => void; /** Its picture. */ start?: ReactNode; title: string; sub?: ReactNode; /** Such as the change in DPS. */ end?: ReactNode};

/** A row that selects something. */
export function Row({selected, onClick, start, title, sub, end}: Props) {
  return (
    <button type="button" className={css.row} aria-pressed={selected} onClick={onClick}>
      {start}
      <span className={css.text}><b>{title}</b>{sub && <span>{sub}</span>}</span>
      {end && <span className={css.end}>{end}</span>}
    </button>
  );
}

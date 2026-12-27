import {ClassArt} from './ClassArt';
import css from './ClassTile.module.css';
import {tint} from './tint';

type Props = {title: string; sub: string; /** Who can play it. */ lock?: string; color: string; icons: number[]; selected: boolean; onClick: () => void};

/** A class to choose. */
export function ClassTile({title, sub, lock, color, icons, selected, onClick}: Props) {
  return (
    <button type="button" className={css.tile} aria-pressed={selected} onClick={onClick} {...tint(color)}>
      <ClassArt icons={icons} />
      <span className={css.text}><b>{title}</b><span>{sub}</span>{lock && <span className={css.lock}>{lock}</span>}</span>
    </button>
  );
}

import css from './ClassArt.module.css';
import {Sprite} from './Sprite';

/** Three skill pictures side by side with a line in the colour of the class. Without a class: three quiet tiles. */
export function ClassArt({icons, line = true}: {icons: number[]; line?: boolean}) {
  return (
    <span aria-hidden="true" className={line ? `${css.art} ${css.line}` : css.art}>
      {[0, 1, 2].map(n => <span key={n} className={css.part}>{icons[n] !== undefined && <Sprite icon={icons[n]} name="" size="fill" bare />}</span>)}
    </span>
  );
}

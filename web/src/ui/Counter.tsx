import css from './Counter.module.css';
import {Icon} from './Icon';

/** A whole number with a button to lower and one to raise it. */
export function Counter({value, name, least = 0, most = Infinity, onChange}: {value: number; name: string; least?: number; most?: number; onChange: (value: number) => void}) {
  return (
    <span className={css.counter}>
      <button type="button" className={css.step} aria-label={`${name}: less`} disabled={value <= least} onClick={() => onChange(value - 1)}><Icon name="minus" size={16} /></button>
      <output>{value}</output>
      <button type="button" className={css.step} aria-label={`${name}: more`} disabled={value >= most} onClick={() => onChange(value + 1)}><Icon name="plus" size={16} /></button>
    </span>
  );
}

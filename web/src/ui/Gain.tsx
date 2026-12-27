import css from './Gain.module.css';
import {num} from './number';

/** A change in DPS. `unit` writes "DPS" behind it; without it the word has to stand close by. */
export function Gain({value, unit = false}: {value: number; unit?: boolean}) {
  const whole = Math.round(value), sign = whole > 0 ? '+' : whole < 0 ? '-' : '±';
  return (
    <span className={whole > 0 ? css.up : whole < 0 ? css.down : css.same}>
      {Number.isNaN(whole) ? '?' : sign + num(Math.abs(whole))}{unit && ' DPS'}
    </span>
  );
}

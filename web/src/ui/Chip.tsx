import type {ReactNode} from 'react';
import css from './Chip.module.css';
import {num} from './number';

/** A row of filters. On phones it scrolls sideways. */
export function Chips({label, children}: {label: string; children: ReactNode}) {
  return <div role="group" aria-label={label} className={css.chips}>{children}</div>;
}

export function Chip({on, count, onClick, disabled, children}: {on: boolean; count?: number; onClick: () => void; disabled?: boolean; children: ReactNode}) {
  return (
    <button type="button" className={css.chip} aria-pressed={on} onClick={onClick} disabled={disabled}>
      {children}{count !== undefined && <> <span>{num(count)}</span></>}
    </button>
  );
}

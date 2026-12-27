import type {ReactNode} from 'react';
import {Link} from 'react-router';
import css from './Card.module.css';
import {tint} from './tint';

/** A card that opens a page. `top` holds the pictures, without padding. */
export function Card({to, color, top, children}: {to: string; color?: string; top?: ReactNode; children: ReactNode}) {
  return (
    <Link to={to} className={css.card} {...tint(color)}>
      {top}
      <span className={css.body}>{children}</span>
    </Link>
  );
}

import type {ReactNode} from 'react';
import {Link} from 'react-router';
import css from './Layout.module.css';

/** The two columns of a step, with the way back and on below the right one. What lies in `below` comes after both and moves nothing. On phones they become one: first `main`, then
 *  `side`, then what lies in `Late`. */
export function Layout({main, side, below, back, next, even = false}: {main: ReactNode; side?: ReactNode; below?: ReactNode; /** Both columns get about the same room. */ even?: boolean; back: {to: string; name: string}; next?: {to: string; name: string}}) {
  return (
    <>
    <div className={even ? `${css.columns} ${css.even}` : css.columns}>
      <div className={css.main}>{main}</div>
      <section aria-label="Details" className={css.side}>
        {side}
        <div className={css.go}><Link to={back.to}>{back.name}</Link>{next && <Link to={next.to} className={css.next}>Next: {next.name}</Link>}</div>
      </section>
    </div>
    {below && <div className={css.below}>{below}</div>}
    </>
  );
}

export const Late = ({children}: {children: ReactNode}) => <div className={css.late}>{children}</div>;

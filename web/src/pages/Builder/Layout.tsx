import type {ReactNode} from 'react';
import {Link} from 'react-router';
import css from './Layout.module.css';

/** The two columns of a step, with the way back and on below the right one. On phones they become one: first `main`, then
 *  `side`, then what lies in `Late`. */
export function Layout({main, side, back, next}: {main: ReactNode; side?: ReactNode; back: {to: string; name: string}; next?: {to: string; name: string}}) {
  return (
    <div className={css.columns}>
      <div className={css.main}>{main}</div>
      <section aria-label="Details" className={css.side}>
        {side}
        <div className={css.go}><Link to={back.to}>{back.name}</Link>{next && <Link to={next.to} className={css.next}>Next: {next.name}</Link>}</div>
      </section>
    </div>
  );
}

export const Late = ({children}: {children: ReactNode}) => <div className={css.late}>{children}</div>;

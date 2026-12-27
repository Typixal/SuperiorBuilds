import {useId, type ReactNode} from 'react';
import css from './Panel.module.css';

/** A box with a heading. `aside` stands at the right of the heading. */
export function Panel({title, aside, children}: {title?: string; aside?: ReactNode; children: ReactNode}) {
  const id = useId();
  return (
    <section className={css.panel} aria-labelledby={title && id}>
      {title && <div className={css.head}><h2 id={id} className="wide">{title}</h2>{aside && <div className={css.aside}>{aside}</div>}</div>}
      {children}
    </section>
  );
}

/** A box inside a panel. */
export const Well = ({children}: {children: ReactNode}) => <div className={css.well}>{children}</div>;

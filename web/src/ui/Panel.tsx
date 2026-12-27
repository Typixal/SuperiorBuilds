import {useId, type ReactNode} from 'react';
import css from './Panel.module.css';

/** A box with a heading. `aside` stands at the right of the heading. */
export function Panel({title, aside, small = false, tight = false, children}: {title?: string; aside?: ReactNode; /** With a smaller heading, for a box at the side. */ small?: boolean; /** The same with less room, for several boxes close together. */ tight?: boolean; children: ReactNode}) {
  const id = useId(), little = small || tight, Heading = little ? 'h3' : 'h2';
  return (
    <section className={[css.panel, little && css.small, tight && css.tight].filter(Boolean).join(' ')} aria-labelledby={title && id}>
      {title && <div className={css.head}><Heading id={id} className={little ? undefined : 'wide'}>{title}</Heading>{aside && <div className={css.aside}>{aside}</div>}</div>}
      {children}
    </section>
  );
}

/** A box inside a panel. */
export const Well = ({children}: {children: ReactNode}) => <div className={css.well}>{children}</div>;

import {useId, type ReactNode} from 'react';
import css from './Panel.module.css';

/** A box with a heading. `aside` stands at the right of the heading. */
export function Panel({title, aside, small = false, children}: {title?: string; aside?: ReactNode; /** With a smaller heading, for a box at the side. */ small?: boolean; children: ReactNode}) {
  const id = useId(), Heading = small ? 'h3' : 'h2';
  return (
    <section className={small ? `${css.panel} ${css.small}` : css.panel} aria-labelledby={title && id}>
      {title && <div className={css.head}><Heading id={id} className={small ? undefined : 'wide'}>{title}</Heading>{aside && <div className={css.aside}>{aside}</div>}</div>}
      {children}
    </section>
  );
}

/** A box inside a panel. */
export const Well = ({children}: {children: ReactNode}) => <div className={css.well}>{children}</div>;

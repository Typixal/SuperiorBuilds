import type {ReactNode} from 'react';
import css from './Empty.module.css';

/** For a view with nothing in it: what happened, and one way on as its child. */
export function Empty({text, children}: {text: string; children?: ReactNode}) {
  return <div className={css.empty}><p>{text}</p>{children}</div>;
}

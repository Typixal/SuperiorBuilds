import {useTitle} from '../ui/useTitle';
import css from './Placeholder.module.css';

/** Stands in for a page that is not built yet. */
export function Placeholder({title, home = false}: {title: string; home?: boolean}) {
  useTitle(home ? null : title);
  return <div className={css.page}><h1 className="wide">{title}</h1></div>;
}

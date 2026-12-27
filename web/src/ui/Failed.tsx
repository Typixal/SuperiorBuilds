import {Button} from './Button';
import css from './Failed.module.css';

/** For a list that could not be loaded. */
export function Failed({error, retry}: {error: string; retry: () => void}) {
  return <div role="alert" className={css.failed}><p>{error}</p><Button onClick={retry}>Try again</Button></div>;
}

import {Link} from 'react-router';
import {SearchBox} from '../../search/SearchBox';
import {useTitle} from '../../ui/useTitle';
import css from './NotFound.module.css';

export function NotFound() {
  useTitle('Page not found');
  return (
    <div className={css.page}>
      <h1 className="wide">Page not found</h1>
      <p>There is no page at this address. Search for what you need, or <Link to="/">go to the home page</Link>.</p>
      <SearchBox />
    </div>
  );
}

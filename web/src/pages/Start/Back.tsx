import type {ReactNode} from 'react';
import {Link} from 'react-router';
import {Icon} from '../../ui/Icon';
import css from './Back.module.css';

/** The top of each way to start: the link back, the title, and a line below it that phones leave out. */
export const Back = ({title, children}: {title: string; children: ReactNode}) => (
  <div className={css.top}>
    <Link to="/build/start"><Icon name="back" size={18} />Other ways to start</Link>
    <h1 className="wide">{title}</h1>
    <p>{children}</p>
  </div>
);

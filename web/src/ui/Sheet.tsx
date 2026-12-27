import type {ReactNode} from 'react';
import {Icon} from './Icon';
import {Modal} from './Modal';
import css from './Sheet.module.css';

type Props = {title: string; /** A small line above the title. */ over?: string; /** A picture before the title. */ start?: ReactNode; onClose: () => void; children: ReactNode};

/** Slides up from the bottom on phones. Render it to open it. */
export function Sheet({title, over, start, onClose, children}: Props) {
  return (
    <Modal label={title} className={css.sheet} onClose={onClose}>
      <div className={css.inside}>
        <div className={css.head}>
          {start}
          <div className={css.title}>{over && <span>{over}</span>}<h2 className="wide">{title}</h2></div>
          <button type="button" className={css.close} aria-label="Close" onClick={onClose}><Icon name="close" size={20} /></button>
        </div>
        {children}
      </div>
    </Modal>
  );
}

import type {ReactNode} from 'react';
import {Button} from './Button';
import css from './Dialog.module.css';
import {Modal} from './Modal';

type Props = {title: string; onClose: () => void; children: ReactNode};

/** A window over the page. Render it to open it. */
export function Dialog({title, onClose, children}: Props) {
  return (
    <Modal label={title} className={css.dialog} onClose={onClose}>
      <div className={css.inside}>
        <div className={css.head}><h2 className="wide">{title}</h2><Button kind="quiet" onClick={onClose}>Close</Button></div>
        {children}
      </div>
    </Modal>
  );
}

import {useId} from 'react';
import {Icon} from '../ui/Icon';
import {Modal} from '../ui/Modal';
import {Hits, SeeAll} from './Hits';
import css from './SearchWindow.module.css';
import {useQuick} from './useSearch';

/** The search over any page. Opening something closes it, since the page changes. */
export function SearchWindow({onClose}: {onClose: () => void}) {
  const id = useId(), quick = useQuick(7, 0), {text, top, active, hits, ready, error} = quick, asked = !!text.trim();
  return (
    <Modal label="Quick search" className={css.window} onClose={onClose}>
      <form role="search" className={css.head} onSubmit={event => { event.preventDefault(); quick.go(); }}>
        <Icon name="search" />
        <input autoFocus type="search" role="combobox" aria-label="Quick search" placeholder="Find an item, skill, class or build" autoComplete="off"
          aria-expanded={top.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={top.length ? `${id}-${active}` : undefined}
          value={text} onChange={event => quick.type(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Escape') return void quick.move(event);
            // The browser would only empty the box.
            event.preventDefault();
            onClose();
          }} />
        <button type="button" onClick={onClose}>Close</button>
      </form>
      {top.length > 0 && <div className={css.hits}><Hits id={id} hits={top} active={active} size={36} onPoint={quick.setActive} /></div>}
      <p role="status" className={css.note}>{top.length ? '' : error ?? (!asked ? 'Search items, spells, passives, skills, classes, builds and more.' : ready ? 'Nothing matches. Check the spelling, or try part of the name.' : '')}</p>
      <div className={css.foot}>
        <span><kbd>↑ ↓</kbd>Move</span><span><kbd>Enter</kbd>Open</span><span><kbd>Esc</kbd>Close</span>
        {top.length > 0 && <SeeAll text={text} count={hits.length} className={css.all} />}
      </div>
    </Modal>
  );
}

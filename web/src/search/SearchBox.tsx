import {useEffect, useId, useRef, useState} from 'react';
import {useLocation} from 'react-router';
import {Icon} from '../ui/Icon';
import {Hits, SeeAll} from './Hits';
import css from './SearchBox.module.css';
import {useQuick} from './useSearch';

/** The visible search box with the best matches below it. Enter opens the results page, or the match picked with the arrows. */
export function SearchBox({onWindow}: {/** Opens the search window. Without it there is no button for that. */ onWindow?: () => void}) {
  const input = useRef<HTMLInputElement>(null), id = useId(), {key} = useLocation();
  const [open, setOpen] = useState(false), [used, setUsed] = useState(false);
  const quick = useQuick(5, -1, used), {text, type, top, active, hits, ready, error} = quick;
  const shown = open && !!text.trim() && (ready || !!error);
  useEffect(() => { type(''); setOpen(false); }, [key]);

  return (
    <div className={css.search} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <form role="search" className={css.box} onSubmit={event => { event.preventDefault(); quick.go(); }}>
        <Icon name="search" size={18} />
        <input ref={input} type="search" role="combobox" aria-label="Search the site" placeholder="Search items, skills, builds" autoComplete="off"
          aria-expanded={shown && top.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={shown && active >= 0 ? `${id}-${active}` : undefined}
          value={text} onChange={event => { type(event.target.value); setOpen(true); }} onFocus={() => { setUsed(true); setOpen(true); }} onClick={() => setOpen(true)}
          onKeyDown={event => {
            if (event.key === 'Escape' && shown) {
              // The browser would also empty the box.
              event.preventDefault();
              type(text);
              setOpen(false);
            } else if (quick.move(event)) setOpen(true);
          }} />
        {onWindow && <button type="button" className={css.key} aria-label="Open quick search" onClick={onWindow}>Ctrl K</button>}
      </form>
      {shown && (
        // Safari does not focus a link that is pressed, so the box would lose the focus and the list would be gone before the click.
        <div className={css.list} onMouseDown={event => event.preventDefault()}>
          {top.length > 0 && <Hits id={id} hits={top} active={active} size={32} />}
          {top.length > 0 ? <SeeAll text={text} count={hits.length} className={css.all} /> : <p role="status">{error ?? 'Nothing matches.'}</p>}
        </div>
      )}
    </div>
  );
}

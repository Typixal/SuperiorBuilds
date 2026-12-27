import {useId, useRef, type ReactNode} from 'react';
import css from './Term.module.css';

/** A word that explains itself on hover, on focus and on a tap. */
export function Term({meaning, children}: {meaning: string; children: ReactNode}) {
  const id = useId(), word = useRef<HTMLButtonElement>(null), note = useRef<HTMLSpanElement>(null);
  function show() {
    const box = note.current!, at = word.current!.getBoundingClientRect();
    if (!box.matches(':popover-open')) box.showPopover();
    const {width, height} = box.getBoundingClientRect(), below = at.bottom + 8;
    box.style.left = `${Math.max(12, Math.min(at.left, document.documentElement.clientWidth - width - 12))}px`;
    box.style.top = `${below + height > innerHeight ? Math.max(12, at.top - height - 8) : below}px`;
  }
  const hide = () => note.current?.hidePopover();
  return (
    <>
      <button type="button" ref={word} className={css.term} data-inline="" aria-describedby={id} onClick={show} onFocus={show} onBlur={hide}
        onPointerEnter={event => { if (event.pointerType === 'mouse') show(); }} onPointerLeave={event => { if (event.pointerType === 'mouse') hide(); }}>{children}</button>
      <span role="tooltip" id={id} popover="auto" ref={note} className={css.note}>{meaning}</span>
    </>
  );
}

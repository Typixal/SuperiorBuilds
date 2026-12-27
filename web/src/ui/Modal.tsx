import {useLayoutEffect, useRef, type KeyboardEvent, type ReactNode} from 'react';

const STOPS = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]';

/** What Dialog and Sheet share: it lies over the page, keeps the focus, and closes on Escape and on a press outside. */
export function Modal({label, className, onClose, children}: {label: string; className?: string; onClose: () => void; children: ReactNode}) {
  const box = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = box.current!, before = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (before instanceof HTMLElement) before.focus({preventScroll: true});
    };
  }, []);
  /** The browser lets Tab leave a dialog for its own buttons. Here it goes round. */
  function keepInside(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    // One may lie over another. The one below has no say.
    event.stopPropagation();
    const stops = [...box.current!.querySelectorAll<HTMLElement>(STOPS)].filter(e => e.tabIndex >= 0 && e.checkVisibility());
    const first = stops[0], last = stops.at(-1), now = document.activeElement;
    if (!first || !last) return event.preventDefault();
    const out = event.shiftKey ? now === first || now === box.current : now === last;
    if (!out) return;
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
  return (
    <dialog ref={box} aria-label={label} className={className} onKeyDown={keepInside}
      onCancel={event => { event.preventDefault(); onClose(); }}
      // The dialog has no padding of its own, so a press on it is one on the dark page around it.
      onPointerDown={event => { if (event.target === box.current) onClose(); }}>
      {children}
    </dialog>
  );
}

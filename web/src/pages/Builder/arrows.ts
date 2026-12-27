import type {KeyboardEvent} from 'react';

const at = (e: Element) => e.getBoundingClientRect();
/** Moves the focus with the arrow keys, Home and End between the choices of a list, which have `data-choice`. They may lie in rows and in several groups. */
export function moveFocus(event: KeyboardEvent<HTMLElement>) {
  const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-choice]')], here = all.indexOf(document.activeElement as HTMLElement), {key} = event;
  if (here < 0 || event.ctrlKey || event.altKey || event.metaKey) return;
  const now = at(all[here]!);
  /** The nearest one in the next row up or down. */
  const beside = (down: boolean) => {
    const far = all.filter(e => down ? at(e).top > now.top + 1 : at(e).top < now.top - 1), top = (down ? Math.min : Math.max)(...far.map(e => at(e).top));
    return far.filter(e => Math.abs(at(e).top - top) < 2).sort((a, b) => Math.abs(at(a).left - now.left) - Math.abs(at(b).left - now.left))[0];
  };
  const to = key === 'ArrowRight' ? all[here + 1] : key === 'ArrowLeft' ? all[here - 1] : key === 'ArrowDown' ? beside(true) : key === 'ArrowUp' ? beside(false) : key === 'Home' ? all[0] : key === 'End' ? all.at(-1) : null;
  if (to === null) return;
  event.preventDefault();
  to?.focus();
}

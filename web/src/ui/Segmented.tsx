import {useRef, type KeyboardEvent} from 'react';
import css from './Segmented.module.css';

type Props<T extends string> = {label: string; options: {value: T; name: string}[]; value: T; onChange: (value: T) => void};

/** A switch of two or three. One tab stop, and the arrow keys move and choose. */
export function Segmented<T extends string>({label, options, value, onChange}: Props<T>) {
  const group = useRef<HTMLDivElement>(null);
  function move(event: KeyboardEvent) {
    const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (options.findIndex(o => o.value === value) + step + options.length) % options.length;
    onChange(options[next]!.value);
    (group.current!.children[next] as HTMLElement).focus();
  }
  return (
    <div role="radiogroup" aria-label={label} className={css.group} ref={group} onKeyDown={move}>
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} onClick={() => onChange(o.value)}>{o.name}</button>
      ))}
    </div>
  );
}

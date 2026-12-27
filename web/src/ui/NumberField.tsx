import {useEffect, useRef, type ReactNode} from 'react';
import css from './NumberField.module.css';

/** A number the player can set. It counts once they are done: on Enter, on leaving the field and on a press on its arrows. */
export function NumberField({label, value, was, back, min = 0, onSet}: {label: ReactNode; value: number; /** Without the trial. */ was?: number; /** The average that an own number took the place of. */ back?: number | null; min?: number; onSet: (value: number | null) => void}) {
  const box = useRef<HTMLInputElement>(null), latest = useRef({value, onSet});
  latest.current = {value, onSet};
  // React has no event for "done".
  useEffect(() => {
    const input = box.current!, done = () => {
      const typed = input.value === '' || !Number.isFinite(+input.value) ? null : Math.max(min, +input.value);
      input.value = String(typed ?? latest.current.value);
      latest.current.onSet(typed);
    };
    input.addEventListener('change', done);
    return () => input.removeEventListener('change', done);
  }, [min]);
  useEffect(() => { box.current!.value = String(value); }, [value]);
  return (
    <div className={css.number}>
      <label><span>{label}{was !== undefined && <> <small>Was {was}</small></>}</span><input ref={box} type="number" min={min} step="any" defaultValue={value} /></label>
      {back != null && <button type="button" onClick={() => onSet(null)}>Back to the average, {back}</button>}
    </div>
  );
}

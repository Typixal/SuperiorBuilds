import {useEffect, useRef, useState} from 'react';
import {useSearchParams} from 'react-router';

const WRITE_AFTER = 200;

/** The filters of a list, kept in the address. `text` is what stands in its search box, which the address holds as `q`. */
export function useAddress() {
  const [params, setParams] = useSearchParams(), asked = params.get('q') ?? '';
  // The box answers at once. The address follows a moment later, because browsers limit how often it may change.
  const [text, setText] = useState(asked), written = useRef(asked), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (asked === written.current) return;
    clearTimeout(timer.current);
    written.current = asked;
    setText(asked);
  }, [asked]);
  useEffect(() => () => clearTimeout(timer.current), []);

  /** Empty values go out of the address. Another filter starts the list from its beginning. */
  const set = (values: Record<string, string>) => setParams(now => {
    if (!('show' in values)) now.delete('show');
    for (const [name, value] of Object.entries(values)) {
      if (value) now.set(name, value);
      else now.delete(name);
    }
    return now;
  }, {replace: true, preventScrollReset: true});
  // For the timer, which would otherwise write the filters as they were when it started.
  const latest = useRef(set);
  useEffect(() => { latest.current = set; });
  function type(next: string) {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      written.current = next.trim() ? next : '';
      latest.current({q: written.current});
    }, WRITE_AFTER);
  }
  /** Takes all filters away, apart from those that `keep` names. */
  function clear(keep: string[] = []) {
    clearTimeout(timer.current);
    written.current = '';
    setText('');
    setParams(Object.fromEntries([...params].filter(([name]) => keep.includes(name))), {replace: true, preventScrollReset: true});
  }
  return {params, text, type, set, clear};
}

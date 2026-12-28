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

  // Read from the address itself: the page may not be drawn again yet since the last change.
  const inAddress = () => new URLSearchParams(window.location.search);
  /** Empty values go out of the address. Another filter starts the list from its beginning. */
  const set = (values: Record<string, string>) => {
    const now = inAddress();
    if (!('show' in values)) now.delete('show');
    for (const [name, value] of Object.entries(values)) {
      if (value) now.set(name, value);
      else now.delete(name);
    }
    setParams(now, {replace: true, preventScrollReset: true});
  };
  function type(next: string) {
    setText(next);
    clearTimeout(timer.current);
    const here = window.location.pathname;
    timer.current = setTimeout(() => {
      // A link may be opening another page, which has the address already.
      if (window.location.pathname !== here) return;
      written.current = next.trim() ? next : '';
      set({q: written.current});
    }, WRITE_AFTER);
  }
  /** Takes all filters away, apart from those that `keep` names. */
  function clear(keep: string[] = []) {
    clearTimeout(timer.current);
    written.current = '';
    setText('');
    setParams(Object.fromEntries([...inAddress()].filter(([name]) => keep.includes(name))), {replace: true, preventScrollReset: true});
  }
  return {params, text, type, set, clear};
}

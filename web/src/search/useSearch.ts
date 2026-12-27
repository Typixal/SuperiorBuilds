import {useEffect, useMemo, useState, type KeyboardEvent} from 'react';
import {useNavigate} from 'react-router';
import {load, loadSettings, type SearchType} from '../data/load';
import {matcher, type Hit} from './match';

type Index = {match: (query: string) => Hit[]; counts: Record<SearchType, number>};
let ready: Index | undefined, loading: Promise<Index> | undefined;
function index(): Promise<Index> {
  return loading ??= Promise.all([load('search'), loadSettings()]).then(([rows, settings]) => {
    const counts = Object.fromEntries(Object.entries(rows).map(([type, list]) => [type, list.length])) as Index['counts'];
    return ready = {match: matcher(rows, settings), counts};
  }).catch(error => {
    loading = undefined;
    throw error;
  });
}

/** What matches the text, best first. The list is loaded once, when `on` is first true. */
export function useSearch(text: string, on = true) {
  const [now, setNow] = useState(ready), [error, setError] = useState<string | null>(null), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!on || now) return;
    let here = true;
    index().then(found => { if (here) setNow(found); }, (failure: Error) => { if (here) setError(failure.message); });
    return () => { here = false; };
  }, [on, now, attempt]);
  const hits = useMemo(() => now?.match(text) ?? [], [now, text]);
  return {hits, counts: now?.counts, ready: !!now, error, retry: () => { setError(null); setAttempt(attempt + 1); }};
}

export const resultsPage = (text: string) => `/search?${new URLSearchParams({q: text.trim()})}`;

/** Typing, arrows and Enter, the same in the header and in the window. `first` is the match that is picked at once, or -1 for none. */
export function useQuick(limit: number, first: 0 | -1, on = true) {
  const [text, setText] = useState(''), [active, setActive] = useState<number>(first), navigate = useNavigate();
  const search = useSearch(text, on), top = search.hits.slice(0, limit);
  return {
    ...search, text, top, active, setActive,
    type(next: string) { setText(next); setActive(first); },
    /** Moves with the arrows. Returns whether it did. */
    move(event: KeyboardEvent): boolean {
      const down = event.key === 'ArrowDown';
      if (!down && event.key !== 'ArrowUp' || !top.length) return false;
      event.preventDefault();
      setActive(down ? (active + 1) % top.length : (active > 0 ? active : top.length) - 1);
      return true;
    },
    /** Opens the picked match, or all results. */
    go() {
      const to = top[active]?.to ?? (text.trim() && resultsPage(text));
      if (to) navigate(to);
    },
  };
}

import {useEffect, useRef, useState} from 'react';
import {useNavigate} from 'react-router';

/** Asks the engine for something, uses it, and then goes to a page if one is given. Nothing happens if the player has left in the meantime. */
export function useOpen() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), here = useRef(false), navigate = useNavigate();
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  async function run<T>(get: () => T | Promise<T>, open: (found: T) => void, to?: string) {
    setBusy(true);
    setError(null);
    try {
      const found = await get();
      if (!here.current) return;
      open(found);
      if (to) navigate(to);
      else setBusy(false);
    } catch (failure) {
      if (!here.current) return;
      setError(failure instanceof Error ? failure.message : String(failure));
      setBusy(false);
    }
  }
  return {busy, error, run};
}

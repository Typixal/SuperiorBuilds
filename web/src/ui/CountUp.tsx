import {useEffect, useRef, useState} from 'react';
import {num} from './number';

const TIME = 600;

/** A number that counts to its new value. It changes at once with reduced motion. */
export function CountUp({value}: {value: number}) {
  const [shown, setShown] = useState(value), now = useRef(value);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || !Number.isFinite(value);
  useEffect(() => {
    const from = now.current, start = performance.now();
    let frame = 0;
    const show = (v: number) => { now.current = v; setShown(v); };
    if (still || from === value) return show(value);
    const step = (time: number) => {
      const done = Math.min(1, Math.max(0, time - start) / TIME);
      show(done === 1 ? value : from + (value - from) * (1 - (1 - done) ** 4));
      if (done < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, still]);
  return <>{num(still ? value : shown)}</>;
}

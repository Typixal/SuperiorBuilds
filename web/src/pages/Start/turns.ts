import {useEffect, useState} from 'react';

/** One picture on a card with the name below it. */
export type Face = {name: string; icon: number; color: string};
/** The two layers of a card. `front` lies on top and is the only one that fades, so the card is never empty. */
export type Turn = {back: Face; front: Face; shown: boolean};

const EVERY = 1400, FADE = 900;

const another = (faces: Face[], now: Face) => {
  const others = faces.filter(face => face.name !== now.name && face.icon !== now.icon);
  return others[Math.floor(Math.random() * others.length)] ?? now;
};

/** Changes the picture of one card after the other. `first` are the faces to begin with. Nothing changes with reduced motion. */
export function useTurns(sets: Face[][], first: Face[]): Turn[] {
  const [turns, setTurns] = useState(() => first.map((face, n) => ({back: face, front: another(sets[n]!, face), shown: false})));
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let card = -1, later: ReturnType<typeof setTimeout>;
    const only = (n: number, change: (turn: Turn) => Turn) => setTurns(all => all.map((turn, i) => i === n ? change(turn) : turn));
    const timer = setInterval(() => {
      if (document.hidden) return;
      const n = card = (card + 1) % sets.length;
      only(n, turn => ({...turn, shown: !turn.shown}));
      // The covered layer gets the next picture right away, so that it is loaded long before its turn.
      later = setTimeout(() => only(n, turn => turn.shown ? {...turn, back: another(sets[n]!, turn.front)} : {...turn, front: another(sets[n]!, turn.back)}), FADE + 100);
    }, EVERY);
    return () => { clearInterval(timer); clearTimeout(later); };
  }, [sets]);
  return turns;
}

import {useLayoutEffect, type CSSProperties} from 'react';

/** Spread onto a card to give it the colour of a class. Without one it keeps the colour of the page. */
export const tint = (color?: string | null) => (color ? {'data-class': '', style: {'--c': color} as CSSProperties} : {});

/** Gives the whole page the colour of a class, with the tab bar and the search window. Without one it is blue. */
export function useAccent(color?: string | null) {
  useLayoutEffect(() => {
    if (!color) return;
    const {style} = document.documentElement;
    style.setProperty('--c', color);
    return () => { style.removeProperty('--c'); };
  }, [color]);
}

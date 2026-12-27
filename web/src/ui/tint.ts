import type {CSSProperties} from 'react';

/** Spread onto a page or a card to give it the colour of a class. Without one it stays blue. */
export const tint = (color?: string | null) => (color ? {'data-class': '', style: {'--c': color} as CSSProperties} : {});

import type {ReactNode} from 'react';
import type {Term as Entry} from '../data/load';
import {marker, meaningOf, type Marker} from '../data/terms';
import {lists, useList} from '../data/useList';
import {Term} from './Term';

/** Writes a text with the terms of the glossary in it marked. */
export type Say = (text: string) => ReactNode;

const markers = new WeakMap<Entry[], Marker>();
function markerFor(terms: Entry[]): Marker {
  let known = markers.get(terms);
  if (!known) markers.set(terms, known = marker(terms));
  return known;
}

/** Gives a `Say` for each panel, which marks a term only the first time. Ask for a new one whenever the panel is drawn. Do not use it inside a link
 *  or a button. Without the glossary the texts stay plain. */
export function useTerms(): () => Say {
  const {list} = useList(lists.terms);
  return () => {
    const seen = new Set<string>();
    return text => !list ? text : markerFor(list)(text, seen).map((part, n) => typeof part === 'string' ? part : <Term key={n} meaning={meaningOf(part)}>{part.name}</Term>);
  };
}

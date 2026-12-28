import type {Term} from './load';

/** Finds the terms of the glossary in a text. `seen` holds those that are marked already, and gets the new ones. */
export type Marker = (text: string, seen: Set<string>) => (string | Term)[];

/** Terms that are ordinary words too. The capital says nothing where a sentence begins. */
const WORDS = ['Repeat', 'Slow', 'Throw'];
const begins = (text: string, name: string, at: number) => WORDS.includes(name) && text !== name && /(^|[.:!?\n]\s*)$/.test(text.slice(0, at));

export function marker(terms: Term[]): Marker {
  const byName = new Map(terms.map(t => [t.name, t])), names = [...byName.keys(), ...new Set(terms.flatMap(t => t.not ?? []))].sort((a, b) => b.length - a.length).map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // Names are written with a capital, which tells the effect "Slow" from the word.
  const any = new RegExp(`(?<![\\p{L}\\p{N}'’])(?:${names.join('|')})(?![\\p{L}\\p{N}'’])`, 'gu');
  return (text, seen) => {
    const parts: (string | Term)[] = [];
    let from = 0;
    for (const {0: name, index} of text.matchAll(any)) {
      if (seen.has(name) || !byName.has(name) || begins(text, name, index)) continue;
      seen.add(name);
      if (index > from) parts.push(text.slice(from, index));
      parts.push(byName.get(name)!);
      from = index + name.length;
    }
    if (from < text.length) parts.push(text.slice(from));
    return parts;
  };
}

/** The meaning in one line. The pack writes some as a list. */
export const meaningOf = ({text}: Term) => text.split(/\s*[▸\n]\s*/).filter(Boolean).reduce((all, part) => `${all}${/[.:]$/.test(all) ? ' ' : ' · '}${part}`);

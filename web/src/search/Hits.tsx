import {useEffect, useRef} from 'react';
import {Link} from 'react-router';
import {num} from '../ui/number';
import {Sprite} from '../ui/Sprite';
import css from './Hits.module.css';
import {TYPES, type Hit} from './match';
import {resultsPage} from './useSearch';

/** What a match looks like in every list. */
export function HitText({hit, size}: {hit: Hit; size: number}) {
  return <><Sprite icon={hit.icon} name={hit.name.replace(/^\W+/, '')} size={size} /><span className={css.text}><b>{hit.name}</b><span>{hit.sub}</span></span></>;
}

type Props = {id: string; hits: Hit[]; active: number; size: number; /** The pointer moved onto a match. */ onPoint?: (n: number) => void};

/** The matches below a search box. The focus stays in the box, which names the picked one with aria-activedescendant. */
export function Hits({id, hits, active, size, onPoint}: Props) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.children[active]?.scrollIntoView({block: 'nearest'}); }, [active]);
  return (
    <div role="listbox" id={id} aria-label="Best matches" ref={list}>
      {hits.map((hit, n) => (
        <Link key={hit.type + hit.to} to={hit.to} role="option" id={`${id}-${n}`} aria-selected={n === active} tabIndex={-1} className={css.hit} onMouseMove={onPoint && (() => onPoint(n))}>
          <HitText hit={hit} size={size} /><span className={css.type}>{TYPES[hit.type][1]}</span>
        </Link>
      ))}
    </div>
  );
}

export const SeeAll = ({text, count, className}: {text: string; count: number; className?: string}) =>
  <Link to={resultsPage(text)} className={className}>{count === 1 ? 'See the result' : `See all ${num(count)} results`}</Link>;

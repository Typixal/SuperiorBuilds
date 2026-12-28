import {useEffect, useRef, type ReactNode} from 'react';
import {Link} from 'react-router';
import css from './Beside.module.css';
import {num} from './number';
import {useNarrow} from './useNarrow';

type Entry = {name: string; count?: number; on: boolean; /** For something to be careful with. */ warn?: boolean; /** Below the open entry on wide screens. */ parts?: {name: string; to: string}[]} & ({to: string; onClick?: undefined} | {onClick: () => void; to?: undefined});

/** A page with a list at the left to choose from, which is a row to scroll on phones. */
export function Beside({label, list, search, children}: {label: string; list: Entry[]; /** A search field, above the list on phones. */ search?: ReactNode; children: ReactNode}) {
  const box = useRef<HTMLDivElement>(null), chosen = list.findIndex(entry => entry.on), links = list.some(entry => entry.to !== undefined), narrow = useNarrow();
  // On phones the chosen one may lie outside.
  useEffect(() => {
    const row = box.current!, one = row.children[chosen] as HTMLElement | undefined;
    if (one && row.scrollWidth > row.clientWidth) row.scrollLeft = one.offsetLeft - (row.clientWidth - one.offsetWidth) / 2;
  }, [chosen, list.length]);
  const Box = links ? 'nav' : 'div';
  return (
    <div className={css.columns}>
      {narrow && search}
      <Box ref={box as never} aria-label={label} {...(!links && {role: 'group'})} className={css.list}>
        {list.map((entry, n) => {
          const inside = <><span>{entry.name}</span>{entry.count !== undefined && <> <span className={css.count}>{num(entry.count)}</span></>}</>, className = entry.warn ? `${css.entry} ${css.warn}` : css.entry;
          return entry.to === undefined ? <button key={n} type="button" className={className} aria-pressed={entry.on} onClick={entry.onClick}>{inside}</button> : (
            <div key={n} className={css.place}>
              <Link to={entry.to} className={className} aria-current={entry.on ? 'page' : undefined}>{inside}</Link>
              {entry.on && entry.parts && <ul>{entry.parts.map(part => <li key={part.to}><Link to={part.to}>{part.name}</Link></li>)}</ul>}
            </div>
          );
        })}
      </Box>
      <div className={css.main}>{!narrow && search}{children}</div>
    </div>
  );
}

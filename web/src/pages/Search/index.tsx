import {useEffect, useRef, useState} from 'react';
import {Link, useSearchParams} from 'react-router';
import {TYPES, type Hit, type HitType} from '../../search/match';
import {HitText} from '../../search/Hits';
import {useSearch} from '../../search/useSearch';
import {Button} from '../../ui/Button';
import {Chip, Chips} from '../../ui/Chip';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {useTitle} from '../../ui/useTitle';
import css from './Search.module.css';

const IDEAS = ['Enigma', 'fire spell', 'keystone', 'Vampire', 'staff', 'lightning'];
const PAGE = 24, WRITE_AFTER = 200;

/** All results. The address holds the text in `q` and the chosen group in `show`. */
export function Search() {
  useTitle('Search');
  const [params, setParams] = useSearchParams(), asked = params.get('q') ?? '', chosen = params.get('show');
  // The box answers at once. The address follows a moment later, because browsers limit how often it may change.
  const [text, setText] = useState(asked), written = useRef(asked), timer = useRef<ReturnType<typeof setTimeout>>(undefined), input = useRef<HTMLInputElement>(null);
  const {hits, counts, ready, error, retry} = useSearch(text), query = text.trim();

  useEffect(() => {
    // Back, forward, or a search from somewhere else.
    if (asked === written.current) return;
    clearTimeout(timer.current);
    written.current = asked;
    setText(asked);
  }, [asked]);
  useEffect(() => {
    // Not on phones, where the keyboard would cover the results.
    if (!asked || matchMedia('(min-width: 1000px)').matches) input.current!.focus({preventScroll: true});
    return () => clearTimeout(timer.current);
  }, []);

  function type(next: string) {
    setText(next);
    clearTimeout(timer.current);
    const here = window.location.pathname;
    timer.current = setTimeout(() => {
      // A result may be opening, and then the address is already the one of its page.
      if (window.location.pathname !== here) return;
      written.current = next.trim() ? next : '';
      setParams(now => written.current ? {...Object.fromEntries(now), q: next} : {}, {replace: true, preventScrollReset: true});
    }, WRITE_AFTER);
  }

  const groups = new Map<HitType, Hit[]>();
  // The hits are sorted, so the group with the best one comes first.
  for (const hit of hits) groups.set(hit.type, [...groups.get(hit.type) ?? [], hit]);
  const show = groups.has(chosen as HitType) ? chosen as HitType : null;
  const only = (type: HitType | null) => ({q: text, ...(type && {show: type})});

  const status = !ready ? '' : hits.length ? `${num(hits.length)} ${hits.length === 1 ? 'result' : 'results'} for “${query}”`
    : query ? `Nothing matches “${query}”` : `Search ${num(counts!.items)} items, ${num(counts!.spells)} spells, ${num(counts!.passives)} passives and more`;
  return (
    <div className={css.page}>
      <h1 className={`wide ${css.title}`}>Search</h1>
      <form role="search" className={css.box} onSubmit={event => { event.preventDefault(); input.current!.blur(); }}>
        <Icon name="search" />
        <input ref={input} type="search" aria-label="Search everything" placeholder="Name, class, school or mod" autoComplete="off" value={text} onChange={event => type(event.target.value)} />
        {text && <button type="button" onClick={() => { type(''); input.current!.focus(); }}>Clear</button>}
      </form>
      <p role="status" className={css.status}>{status}</p>
      {hits.length > 0 && (
        <div className={css.chips}>
          <Chips label="Show">
            <Chip on={!show} count={hits.length} onClick={() => setParams(only(null))}>All</Chip>
            {(Object.keys(TYPES) as HitType[]).filter(type => groups.has(type)).map(type => (
              <Chip key={type} on={show === type} count={groups.get(type)!.length} onClick={() => setParams(only(type))}>{TYPES[type][0]}</Chip>
            ))}
          </Chips>
        </div>
      )}
      {error && <div role="alert" className={css.panel}><p>{error}</p><Button onClick={retry}>Try again</Button></div>}
      {ready && !hits.length && (
        <section className={css.panel}>
          <h2>Try one of these</h2>
          <div className={css.ideas}>{IDEAS.map(idea => <Chip key={idea} on={false} onClick={() => type(idea)}>{idea}</Chip>)}</div>
        </section>
      )}
      {show ? <Group key={`${show} ${query}`} type={show} hits={groups.get(show)!} /> : [...groups].map(([type, list]) => (
        <Group key={type} type={type} hits={list} all={`?${new URLSearchParams(only(type))}`} />
      ))}
    </div>
  );
}

/** One kind of result: the best four with a link to all of them, or without `all` a long list. */
function Group({type, hits, all}: {type: HitType; hits: Hit[]; all?: string}) {
  const [length, setLength] = useState(PAGE), name = TYPES[type][0], rest = hits.length - length;
  return (
    <>
      <section className={`${css.group} ${all ? css.short : ''}`} aria-label={name}>
        <div className={css.head}>
          <h2>{name} <span>{num(hits.length)}</span></h2>
          {all && hits.length > 3 && <Link to={all} className={hits.length === 4 ? css.phone : undefined}>See all {num(hits.length)}</Link>}
        </div>
        <ul>{hits.slice(0, all ? 4 : length).map(hit => <li key={hit.to}><Link to={hit.to}><HitText hit={hit} size={40} /></Link></li>)}</ul>
      </section>
      {!all && rest > 0 && <div className={css.more}><Button onClick={() => setLength(length + PAGE)}>Show {Math.min(PAGE, rest)} more</Button></div>}
    </>
  );
}

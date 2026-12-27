import {useEffect, useMemo, useRef} from 'react';
import {Link, useNavigate, useParams} from 'react-router';
import type {EntryType} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {newBuild} from '../../engine/client';
import {useBuild} from '../../state/build';
import {useGains} from '../../state/useGains';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {Chip, Chips} from '../../ui/Chip';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Segmented} from '../../ui/Segmented';
import {Select} from '../../ui/Select';
import {Sheet} from '../../ui/Sheet';
import {Sprite} from '../../ui/Sprite';
import {useAddress} from '../../ui/useAddress';
import {useNarrow} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import {NotFound} from '../NotFound';
import {Compare} from './Compare';
import {Details} from './Details';
import css from './List.module.css';
import {columnsFor, entriesOf, isType, sift, TYPES, type Entry} from './entries';
import {rankingsOf, worthOf, type Worth} from './worth';

const CARDS = 14, ROWS = 12, STEP = 24, MOST = 3;
/** Stands between the entries to compare in the address. No id has it. */
const AND = '~';

export function Entries() {
  const {type} = useParams();
  return isType(type) ? <List key={type} type={type} /> : <NotFound />;
}

/** One kind of entries, with what each would do in the open build. The address holds the filters, the open entry and those to compare. */
function List({type}: {type: EntryType}) {
  const {name, many, group: groupName, about, sorts = []} = TYPES[type], narrow = useNarrow(), navigate = useNavigate(), making = useOpen(), chips = useRef<HTMLDivElement>(null);
  const {build: kept, trial, loading, tryIt, keep, open} = useBuild(), {params, text, type: search, set, clear} = useAddress();
  const {list: catalog, error, retry} = useList(lists.catalog), {list: tables, error: noTables, retry: tablesAgain} = useList(lists.tables), {list: start} = useList(lists.start);
  const {list: usage} = useList(lists.usage), {list: builds} = useList(lists.builds);
  useTitle(name);
  // On phones the chips scroll, so the one that is on may lie outside. The counts make them wider.
  useEffect(() => { chips.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({block: 'nearest', inline: 'center'}); }, [start]);

  const all = useMemo(() => catalog && tables && entriesOf(type, catalog, tables), [type, catalog, tables]);
  /** What the player sees in the Builder, so with what is on trial there. */
  const build = trial?.build ?? kept, named = build?.name || 'your build';
  const places = useMemo(() => catalog && build ? rankingsOf(type, catalog, build) : [], [type, catalog, build]), rankings = useGains(build, places);
  const ranked = places.length ? rankings.all(`database ${places.map(p => 'id' in p ? p.id : JSON.stringify(p)).join()}`, places) : undefined, broken = places.filter(rankings.error);
  const worth = useMemo(() => catalog && build && places.length ? worthOf(type, catalog, build, ranked?.gains) : new Map<string, Worth>(), [type, catalog, build, places, ranked?.gains]);
  const goesIn = type === 'items' || type === 'skills' || type === 'spells' || type === 'passives' || type === 'beams', shows = goesIn && !!build, waiting = loading || (shows && !ranked && !broken.length);
  /** The ready builds that use each entry, without those that the site hides. */
  const used = useMemo(() => {
    const known = new Set(builds?.map(b => b.slug)), of = type === 'beams' ? usage?.spells : type === 'multipliers' ? undefined : usage?.[type];
    return Object.fromEntries(Object.entries(of ?? {}).map(([id, slugs]) => [id, slugs.filter(s => known.has(s))]));
  }, [type, usage, builds]);

  const groups = useMemo(() => [...new Set(all?.flatMap(e => e.groups))].sort((a, b) => a.localeCompare(b)), [all]);
  const options = [...(shows ? [{value: '', name: 'Damage added'}, {value: 'name', name: 'Name'}] : [{value: '', name: 'Name'}]), ...(type === 'multipliers' ? [] : [{value: 'used', name: 'Most used'}]), ...sorts.map(s => ({value: s.toLowerCase(), name: s}))];
  const group = groups.find(g => g === params.get('group')) ?? '', sort = options.find(o => o.value === params.get('sort'))?.value ?? '', table = !narrow && params.get('view') === 'table';
  const list = useMemo(() => sift(type, all ?? [], {q: text, group, sort}, ranked ? worth : new Map(), used), [type, all, text, group, sort, ranked, worth, used]);

  const asked = params.get('item'), found = asked ? all?.find(e => e.id === asked) : undefined, chosen = list.find(e => e === found) ?? list[0] ?? found;
  const picked = (params.get('compare') ?? '').split(AND).flatMap(id => all?.find(e => e.id === id) ?? []).slice(0, MOST), pick = (next: Entry[]) => set({compare: next.map(e => e.id).join(AND), show: params.get('show') ?? ''});
  const first = table || narrow ? ROWS : CARDS, shown = Math.max(Math.floor(Number(params.get('show')) || 0), first), rest = list.length - shown;
  const look = (item: string) => set({item, show: params.get('show') ?? ''});

  function add(entry: Entry, {put, key, to, state}: Worth) {
    // Something else on trial stays, as it does between the steps of the Builder.
    if (trial && trial.key !== key) keep();
    tryIt(put, entry.name, {key, added: true});
    navigate(to, {state});
  }
  const addToNew = (entry: Entry) => void making.run(async () => ({...await newBuild(), name: 'New build'}), fresh => {
    open(fresh);
    const {put, key, to, state} = worthOf(type, catalog!, fresh).get(entry.id)!;
    tryIt(put, entry.name, {key, added: true});
    navigate(to, {state});
  });
  const details = (entry: Entry) => {
    const on = worth.get(entry.id), full = picked.length >= MOST && !picked.includes(entry);
    return (
      <Details entry={entry} titled={!narrow} worth={on} on={named} waiting={shows && waiting} builds={(used[entry.id] ?? []).flatMap(slug => builds?.find(b => b.slug === slug) ?? [])}
        skill={type === 'skills' ? entry.id : undefined} error={making.error}
        add={goesIn && (on?.worn ? <Button kind="main" to={on.to} state={on.state}>See it in the Builder</Button>
          : on ? <Button kind="main" onClick={() => add(entry, on)}>Add to build</Button> : !build && !loading && !(type === 'items' && !entry.facts.length && entry.groups[0] === 'Any') && <Button kind="main" disabled={making.busy} onClick={() => addToNew(entry)}>Add to a new build</Button>)}
        compare={<Button disabled={full} aria-pressed={picked.includes(entry)} onClick={() => pick(picked.includes(entry) ? picked.filter(e => e !== entry) : [...picked, entry])}>{picked.includes(entry) ? 'Remove from compare' : full ? 'Compare is full' : 'Compare'}</Button>} />
    );
  };

  const line = <>{about}{about && goesIn && ' '}{shows ? `DPS changes are for ${named}${type === 'skills' ? ', with each skill at rank 5' : ''}.` : goesIn && !loading && <><Link to="/builds">Open a build</Link> to see what each one adds to it.</>}</>;
  return (
    <div className={css.page}>
      <Link to="/database" className={css.back}><Icon name="back" size={18} />Database</Link>
      <div className={css.top}>
        <div><h1 className="wide">{name}</h1><p className={about ? undefined : css.wide}>{line}</p></div>
        {!narrow && <Segmented label="Layout" value={table ? 'table' : 'cards'} onChange={value => set({view: value === 'table' ? value : ''})} options={[{value: 'cards', name: 'Cards'}, {value: 'table', name: 'Table'}]} />}
      </div>
      <div ref={chips}>
        <Chips label="List">
          {(Object.keys(TYPES) as EntryType[]).map(t => <Chip key={t} on={t === type} count={start?.counts[t]} onClick={() => navigate(`/database/${t}${table ? '?view=table' : ''}`)}>{TYPES[t].name}</Chip>)}
        </Chips>
      </div>
      {(error || noTables) && <Failed error={(error || noTables)!} retry={() => { if (error) retry(); if (noTables) tablesAgain(); }} />}
      {!all ? !error && !noTables && <p role="status" className={css.count}>Loading the {many}</p> : (
        <div className={css.columns}>
          <div className={css.main}>
            <div className={css.tools}>
              <Field search label="Search this list" placeholder="Search this list" value={text} onChange={search} />
              <Select label={groupName} value={group} onChange={value => set({group: value})} options={[{value: '', name: 'All'}, ...groups.map(g => ({value: g, name: g}))]} />
              <Select label="Sort by" value={sort} onChange={value => set({sort: value})} options={options} />
            </div>
            {picked.length > 0 && <Compare list={picked} worth={shows ? worth : undefined} waiting={waiting} used={type === 'multipliers' ? undefined : used} onDrop={entry => pick(picked.filter(e => e !== entry))} />}
            {broken.length > 0 && <Failed error={`The engine could not rank these ${many}.`} retry={() => broken.forEach(rankings.again)} />}
            <p role="status" className={css.count}>{num(list.length)} of {num(all.length)} {many}{shows && waiting ? '. Trying each one on your build' : narrow && shows ? `. DPS is for ${named}.` : ''}</p>
            {!list.length ? <Empty text="Nothing fits that."><Button onClick={() => clear(['view', 'compare', 'item'])}>Clear the filters</Button></Empty>
              : waiting ? <div className={css.waiting} />
                : (
                  <section aria-label="Results" className={css.results} data-old={ranked?.old || undefined}>
                    {table ? <Table type={type} list={list.slice(0, shown)} within={list} chosen={chosen} worth={shows ? worth : undefined} used={type === 'multipliers' || type === 'beams' ? undefined : used} onPick={look} /> : (
                      <div className={css.cards}>
                        {list.slice(0, shown).map(e => {
                          const on = worth.get(e.id);
                          return (
                            <button key={e.id} type="button" className={css.card} aria-pressed={e === chosen} onClick={() => look(e.id)}>
                              <Sprite icon={e.icon} name={e.name} size={48} />
                              <span className={css.text}><b>{e.name}</b> <span>{e.sub}</span>{on?.doubt && !on.none && <> <em>{on.doubt.short}</em></>}</span>
                              {on && <> <Change worth={on} /></>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {rest > 0 && <div className={css.more}><Button onClick={() => set({show: String(shown + STEP)})}>Show {Math.min(STEP, rest)} more</Button></div>}
                  </section>
                )}
          </div>
          {!narrow && (chosen && (!waiting || found) ? <aside aria-label="Details" className={css.side}>{details(found && waiting ? found : chosen)}</aside> : <div className={`${css.side} ${css.empty}`} />)}
          {narrow && found && <Sheet title={found.name} sub={<span>{found.sub}</span>} start={<Sprite icon={found.icon} name={found.name} size={80} />} onClose={() => look('')}>{details(found)}</Sheet>}
        </div>
      )}
    </div>
  );
}

const Change = ({worth: {worn, gain, none, doubt}}: {worth: Worth}) => (
  <span className={doubt ? `${css.gain} ${css.unsure}` : css.gain}>{worn ? 'In build' : gain === undefined ? <span className={css.none}>{none}</span> : <><Gain value={gain} /><span className="sr"> DPS</span></>}</span>
);

/** "Sword, Trident and 3 more". */
const few = (groups: string[]) => groups.length > 3 ? `${groups.slice(0, 2).join(', ')} and ${groups.length - 2} more` : groups.join(', ');

type TableProps = {type: EntryType; list: Entry[]; /** All that fit, which decide the columns. */ within: Entry[]; chosen?: Entry; worth?: Map<string, Worth>; used?: Record<string, string[]>; onPick: (id: string) => void};
function Table({type, list, within, chosen, worth, used, onPick}: TableProps) {
  const columns = columnsFor(type, within);
  return (
    <div className={css.box}>
      <table className={css.table}>
        <thead><tr>
          <th colSpan={2} scope="col">Name</th><th scope="col" className={css.left}>{TYPES[type].group}</th>
          {columns.map(({name, look}) => <th key={name} scope="col" className={look && css.left}>{name}</th>)}
          {used && <th scope="col">Builds</th>}{worth && <th scope="col">DPS</th>}
        </tr></thead>
        <tbody>
          {list.map(e => {
            const on = worth?.get(e.id);
            return (
              <tr key={e.id} data-on={e === chosen || undefined} onClick={() => onPick(e.id)}>
                <td><Sprite icon={e.icon} name={e.name} size={40} /></td>
                <th scope="row"><button type="button" aria-pressed={e === chosen}><b>{e.name}</b></button></th>
                <td className={css.left}>{type === 'multipliers' ? e.groups[0] : few(e.groups)}</td>
                {columns.map(({name, look, of}) => <td key={name} className={look && css[look]}>{look === 'long' ? <span>{of(e) || '–'}</span> : of(e) || '–'}</td>)}
                {used && <td>{used[e.id]?.length || '–'}</td>}
                {worth && <td>{on && <Change worth={on} />}{on?.doubt && !on.none && <em>{on.doubt.short}</em>}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

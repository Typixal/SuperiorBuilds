import {useEffect, useLayoutEffect, useState} from 'react';
import {Link, useSearchParams} from 'react-router';
import {fold} from '../../engine/logic.js';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {useGains} from '../../state/useGains';
import {Button} from '../../ui/Button';
import {Chip, Chips} from '../../ui/Chip';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Segmented} from '../../ui/Segmented';
import {Select} from '../../ui/Select';
import {Sheet} from '../../ui/Sheet';
import {Sprite} from '../../ui/Sprite';
import {useNarrow} from '../../ui/useNarrow';
import {adds, byGain, factsOf, MADE, materialOf, type Choice} from '../Builder/choices';
import {ItemFacts} from '../Builder/ItemFacts';
import type {PickKind} from '../Builder/picks';
import {ResultBar} from '../Builder/ResultBar';
import {useFrame} from '../Builder/shared';
import {shelfOf, type Column} from '../Builder/shelves';
import css from './Browse.module.css';

const STEP = 24, ANY_CAST = 'Any cast';

/** Everything that fits one place of the open build, or that can be added to a list of it, ranked for it. */
export function Browse({of}: {of: 'gear' | PickKind}) {
  const {build: kept, trial, result, tryIt, drop, keep, change} = useBuild(), {build, catalog} = useFrame(), {advanced} = usePrefs(), narrow = useNarrow();
  const [params, setParams] = useSearchParams(), [text, setText] = useState(''), [shown, setShown] = useState(STEP), [picked, setPicked] = useState(''), [open, setOpen] = useState(false);
  const [material, setMaterial] = useState(() => materialOf(build));
  const shelf = shelfOf(kept!, of, params.get('slot'), material), {one, places} = shelf, gains = useGains(catalog ? kept : null, places), ranked = gains.all(`${shelf.key} ${material}`, places), old = ranked?.old || undefined;
  // Whoever comes here or leaves goes on, so what is on trial stays. Before the first paint, so that the list is ranked only once.
  useLayoutEffect(() => {
    keep();
    return keep;
  }, [keep]);
  useEffect(() => setShown(STEP), [text, params]);
  if (!catalog) return <p role="status" className={css.count}>Loading the {one}s</p>;

  const sort = params.get('sort') ?? 'best', kind = params.get('kind') ?? '', mod = params.get('mod') ?? '', cast = params.get('cast') ?? '', table = !narrow && params.get('view') === 'table';
  const set = (name: string, value: string) => setParams(old => {
    if (value) old.set(name, value);
    else old.delete(name);
    return old;
  }, {replace: true, preventScrollReset: true});
  const all = shelf.choices(catalog, ranked?.gains ?? []), ready = !!ranked, broken = places.filter(gains.error), waiting = !ready && !broken.length;
  const {order: known} = shelf.groups, groups = known.concat([...new Set(all.map(c => c.group))].filter(g => !known.includes(g)).sort()).map(name => ({name, count: all.filter(c => c.group === name).length})).filter(g => g.count);
  const words: string[] = fold(text.trim()).split(/\s+/).filter(Boolean), has = (where: string) => { const plain = fold(where); return words.every(w => plain.includes(w)); };
  const values = (of: (c: Choice) => string | undefined) => [...new Set(all.map(of))].filter(v => v !== undefined).sort((a, b) => a.localeCompare(b, undefined, {numeric: true}));
  const list = all.filter(c => (!kind || c.group === kind) && (!mod || c.mod === mod) && (!cast || c.cast === cast) && has(shelf.search.of(c)));
  const name = (a: Choice, b: Choice) => a.name.localeCompare(b.name), by = (of: (c: Choice) => number | null | undefined) => (a: Choice, b: Choice) => (of(b) ?? -1) - (of(a) ?? -1) || name(a, b);
  const order = sort === 'damage' ? by(c => c.item?.damage) : sort === 'armor' ? by(c => c.item?.armor) : sort === 'name' || !ready ? name : byGain;
  // What has the words in its name comes before what only has them elsewhere.
  const named = new Set(words.length ? list.filter(c => has(c.name)) : []);
  list.sort((a, b) => Number(named.has(b)) - Number(named.has(a)) || order(a, b));
  const chosen = all.find(c => c.id === picked) ?? list[0], most = Math.max(1, ...list.map(c => c.doubt ? 0 : c.gain ?? 0)), better = list.filter(c => !c.doubt && adds(c.gain)).length;
  const clear = () => { setText(''); setParams(of === 'gear' ? {slot: params.get('slot') ?? 'weapon'} : {}, {replace: true, preventScrollReset: true}); };
  const now = (trial ? result?.before : result?.report.dps) ?? null, keyOf = (c: Choice) => `${shelf.key} ${c.id}`;
  const look = (c: Choice) => { setPicked(c.id); setOpen(true); };
  function add(c: Choice) {
    if (trial?.key === keyOf(c)) return drop();
    // The next item takes the place of the last one, but the next spell comes after it.
    if (!shelf.swaps) keep();
    tryIt(c.put, c.name, {key: keyOf(c), added: true});
    // The result bar shows what it did.
    setOpen(false);
  }
  const details = chosen && <Details choice={chosen} now={now} added={trial?.key === keyOf(chosen)} onAdd={() => add(chosen)} off={shelf.remove.name} onOff={() => { change(b => shelf.remove.run(b, chosen)); setOpen(false); }}
    facts={chosen.item ? <ItemFacts item={chosen.item} catalog={catalog} /> : chosen.parts ? <p>{chosen.note}. You can change its parts and what they are made of in the gear step, in Advanced.</p> : <Facts of={chosen} />} />;

  return (
    <div className={css.columns}>
      <div className={css.main}>
        <div className={css.tools}>
          <Field search label={shelf.search.name} placeholder={shelf.search.name} value={text} onChange={setText} />
          <Select label="Sort by" value={sort} onChange={value => set('sort', value === 'best' ? '' : value)} options={Object.entries(shelf.sorts).map(([value, name]) => ({value, name}))} />
          {(advanced || mod) && <Select label={shelf.mods.name} value={mod} onChange={value => set('mod', value)} options={[{value: '', name: shelf.mods.any}, ...values(c => c.mod).map(m => ({value: m, name: m}))]} />}
          {of === 'spells' && (advanced || cast) && <Select label="Cast" value={cast} onChange={value => set('cast', value)} options={[{value: '', name: ANY_CAST}, ...values(c => c.cast).map(c => ({value: c, name: c}))]} />}
          {kind === MADE && <Select label="Made of" value={material} onChange={setMaterial} options={catalog.materials.map(m => ({value: m.id, name: m.name.trim()})).sort((a, b) => a.name.localeCompare(b.name))} />}
          {!narrow && <Segmented label="Layout" value={table ? 'table' : 'cards'} onChange={value => set('view', value === 'table' ? value : '')} options={[{value: 'cards', name: 'Cards'}, {value: 'table', name: 'Table'}]} />}
        </div>
        {groups.length > 1 && (
          <Chips label={shelf.groups.name}>
            <Chip on={!kind} count={all.length} onClick={() => set('kind', '')}>All</Chip>
            {groups.map(g => <Chip key={g.name} on={kind === g.name} count={g.count} onClick={() => set('kind', kind === g.name ? '' : g.name)}>{g.name}</Chip>)}
          </Chips>
        )}
        {broken.length > 0 && <Failed error={`The engine could not rank these ${one}s.`} retry={() => broken.forEach(gains.again)} />}
        <p role="status" className={css.count}>
          {num(list.length)} {one}{list.length === 1 ? '' : 's'}{waiting ? '. Trying each one on your build' : ready ? `, ${num(better)} raise${better === 1 ? 's' : ''} your DPS.` : '.'}{ready && shelf.note && ` ${shelf.note}`}
        </p>
        {!list.length ? <Empty text={`No ${one} fits all of that.`}><Button onClick={clear}>Clear the filters</Button></Empty>
          : waiting ? <div className={css.waiting} />
            : table ? <Table old={old} list={list.slice(0, shown)} chosen={chosen} onPick={look} columns={shelf.columns} />
              : (
                <div className={css.cards} data-old={old}>
                  {list.slice(0, shown).map(c => (
                    <button key={c.id} type="button" className={css.card} aria-pressed={c === chosen} onClick={() => look(c)}>
                      <span className={css.shot}><Sprite icon={c.icon} name={c.name} size={48} bare /></span>
                      <span className={css.text}><b>{c.name}</b><span>{c.parts ? c.note : `${c.kind}, ${c.mod}`}</span>{c.doubt && <em>{c.doubt.short}</em>}</span>
                      <Change choice={c} />
                      {!c.doubt && c.gain! > 0 && <span className={css.bar} style={{width: `${c.gain! / most * 100}%`}} />}
                    </button>
                  ))}
                </div>
              )}
        {!waiting && list.length > shown && <div className={css.more}><Button onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, list.length - shown)} more</Button></div>}
      </div>
      {narrow ? open && chosen && <Sheet title={chosen.name} over={shelf.over} onClose={() => setOpen(false)} foot={<ResultBar slim />}>{details}</Sheet>
        : <section aria-label="Details" className={css.side}>{!waiting && details}<Link to={shelf.back.to} className={css.back}>Back to {shelf.back.name}</Link></section>}
    </div>
  );
}

const Change = ({choice: {worn, gain, none, doubt}}: {choice: Choice}) => (
  <span className={doubt ? `${css.gain} ${css.unsure}` : css.gain}>{worn ? 'In build' : gain === undefined ? none && <span className={css.none}>{none}</span> : <><Gain value={gain} /><span className="sr"> DPS</span></>}</span>
);

function Table({old, list, chosen, onPick, columns}: {old?: boolean; list: Choice[]; chosen?: Choice; onPick: (choice: Choice) => void; columns: Column[]}) {
  return (
    <div className={css.box} data-old={old}>
      <table className={css.table}>
        <thead><tr><th colSpan={2} scope="col">Name</th>{columns.map(({name, look}) => <th key={name} scope="col" className={look && css.left}>{name}</th>)}<th scope="col">DPS</th></tr></thead>
        <tbody>
          {list.map(c => (
            <tr key={c.id} data-on={c === chosen || undefined} onClick={() => onPick(c)}>
              <td><Sprite icon={c.icon} name={c.name} size={40} bare /></td>
              <th scope="row"><button type="button" aria-pressed={c === chosen}><b>{c.name}</b><span>{c.node ? c.kind : c.mod}</span></button></th>
              {columns.map(({name, look, of}) => <td key={name} className={look && css[look]}>{of(c) ?? '–'}</td>)}
              <td><Change choice={c} />{c.doubt && <em>{c.doubt.short}</em>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Details({choice, now, added, onAdd, off, onOff, facts}: {choice: Choice; now: number | null; added: boolean; onAdd: () => void; off: string; onOff: () => void; facts: React.ReactNode}) {
  const {name, icon, kind, mod, gain, worn, doubt} = choice;
  return (
    <div className={css.details}>
      <div className={css.top}><Sprite icon={icon} name={name} size={144} bare /><h3 className="wide">{name}</h3><span>{choice.parts ? mod : `${kind}, ${mod}`}</span></div>
      <div className={css.body}>
        {worn ? <><p className={css.worn}>This is in your build.</p><Button wide onClick={onOff}>{off}</Button></> : <>
          {gain !== undefined && now !== null && <p className={css.change}><b className="wide"><Gain value={gain} /></b> DPS, from {num(now)} to {num(now + gain)}</p>}
          <Button kind="main" wide onClick={onAdd}>{added ? 'Take it out' : 'Add to build'}</Button>
        </>}
        {doubt && <p className={css.doubt}><b>{doubt.title}</b> {doubt.text}</p>}
        {facts}
      </div>
    </div>
  );
}

/** The numbers and the text of a spell or a passive. */
function Facts({of}: {of: Choice}) {
  const {stats, text} = factsOf(of);
  return (
    <>
      {of.none && <p className={css.plain}>{of.none === 'Utility' ? 'This spell deals no damage itself.' : 'The damage of this spell could not be read from the pack, so it is not counted.'}</p>}
      {stats.length > 0 && <p className={css.stats}>{stats.map(([value, name]) => <span key={name}>{value && <b>{value}</b>} {name}</span>)}</p>}
      <p className={text ? undefined : css.plain}>{text || `The pack files list no effect for this ${of.spell ? 'spell' : 'passive'}.`}</p>
    </>
  );
}

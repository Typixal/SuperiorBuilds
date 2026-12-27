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
import {adds, byGain, choicesFor, GROUPS, MADE, materialOf, placesOf, type Choice} from '../Builder/choices';
import {ItemFacts} from '../Builder/ItemFacts';
import {ResultBar} from '../Builder/ResultBar';
import {useFrame} from '../Builder/shared';
import {gearIn, slotAt} from '../Builder/slots';
import css from './Browse.module.css';

const STEP = 24, ANY = 'Any mod';
const SORTS = {best: 'Best for this build', damage: 'Base damage', armor: 'Armor', name: 'Name'};

/** Every item that fits one place of the open build, ranked for it. */
export function Browse() {
  const {build: kept, trial, result, tryIt, drop, keep, change} = useBuild(), {build, catalog} = useFrame(), {advanced} = usePrefs(), narrow = useNarrow();
  const [params, setParams] = useSearchParams(), [text, setText] = useState(''), [shown, setShown] = useState(STEP), [picked, setPicked] = useState(''), [open, setOpen] = useState(false);
  const [material, setMaterial] = useState(() => materialOf(build));
  const slot = slotAt(kept!, params.get('slot')), places = placesOf(kept!, slot, material), gains = useGains(catalog ? kept : null, places), ranked = gains.all(`${slot.key} ${material}`, places), found = ranked?.gains ?? [], old = ranked?.old || undefined;
  // Whoever comes here or leaves goes on, so what is on trial stays. Before the first paint, so that the list is ranked only once.
  useLayoutEffect(() => {
    keep();
    return keep;
  }, [keep]);
  useEffect(() => setShown(STEP), [text, params]);
  if (!catalog) return <p role="status" className={css.count}>Loading the items</p>;

  const sort = params.get('sort') ?? 'best', kind = params.get('kind') ?? '', mod = params.get('mod') ?? '', table = !narrow && params.get('view') === 'table';
  const set = (name: string, value: string) => setParams(old => {
    if (value) old.set(name, value);
    else old.delete(name);
    return old;
  }, {replace: true, preventScrollReset: true});
  const all = choicesFor(catalog, kept!, slot, material, found), ready = !!ranked, broken = places.filter(gains.error), waiting = !ready && !broken.length;
  const weapon = slot.on === 'weapon', groups = GROUPS.concat([...new Set(all.map(c => c.group))].filter(g => !GROUPS.includes(g)).sort()).map(name => ({name, count: all.filter(c => c.group === name).length})).filter(g => g.count);
  const words = fold(text.trim()).split(/\s+/).filter(Boolean), sorts = Object.entries(SORTS).filter(([id]) => id === 'damage' ? slot.on === 'weapon' || slot.on === 'offhand' : id !== 'armor' || slot.on === 'armor');
  const list = all.filter(c => (!kind || c.group === kind) && (!mod || c.mod === mod) && words.every((w: string) => fold(`${c.name} ${c.mod} ${c.kind}`).includes(w)));
  const name = (a: Choice, b: Choice) => a.name.localeCompare(b.name), by = (of: (c: Choice) => number | null | undefined) => (a: Choice, b: Choice) => (of(b) ?? -1) - (of(a) ?? -1) || name(a, b);
  const order = sort === 'damage' ? by(c => c.item?.damage) : sort === 'armor' ? by(c => c.item?.armor) : sort === 'name' || !ready ? name : byGain;
  // What has the words in its name comes before what only has them in its mod.
  const named = new Set(words.length ? list.filter(c => words.every((w: string) => fold(c.name).includes(w))) : []);
  list.sort((a, b) => Number(named.has(b)) - Number(named.has(a)) || order(a, b));
  const chosen = all.find(c => c.id === picked) ?? list[0], most = Math.max(1, ...list.map(c => c.doubt ? 0 : c.gain ?? 0)), better = list.filter(c => !c.doubt && adds(c.gain)).length;
  const clear = () => { setText(''); setParams({slot: slot.key}, {replace: true, preventScrollReset: true}); };
  const now = (trial ? result?.before : result?.report.dps) ?? null, gear = gearIn(kept!, slot), keyOf = (c: Choice) => `${slot.key} item ${c.id}`;
  const look = (c: Choice) => { setPicked(c.id); setOpen(true); };
  function add(c: Choice) {
    if (trial?.key === keyOf(c)) return drop();
    tryIt(b => c.put(gearIn(b, slot)), c.name, {key: keyOf(c), added: true});
    // The result bar shows what it did.
    setOpen(false);
  }
  const details = chosen && <Details choice={chosen} now={now} added={trial?.key === keyOf(chosen)} onAdd={() => add(chosen)} onOff={() => { change(b => { const g = gearIn(b, slot); g.item = ''; g.parts = null; }); setOpen(false); }} facts={chosen.item && <ItemFacts item={chosen.item} catalog={catalog} />} />;
  const back = `/build/gear?slot=${slot.key}`;

  return (
    <div className={css.columns}>
      <div className={css.main}>
        <div className={css.tools}>
          <Field search label="Name or mod" placeholder="Name or mod" value={text} onChange={setText} />
          <Select label="Sort by" value={sort} onChange={value => set('sort', value === 'best' ? '' : value)} options={sorts.map(([value, name]) => ({value, name}))} />
          {(advanced || mod) && <Select label="Mod" value={mod} onChange={value => set('mod', value)} options={[{value: '', name: ANY}, ...[...new Set(all.map(c => c.mod))].sort((a, b) => a.localeCompare(b)).map(m => ({value: m, name: m}))]} />}
          {kind === MADE && <Select label="Made of" value={material} onChange={setMaterial} options={catalog.materials.map(m => ({value: m.id, name: m.name.trim()})).sort((a, b) => a.name.localeCompare(b.name))} />}
          {!narrow && <Segmented label="Layout" value={table ? 'table' : 'cards'} onChange={value => set('view', value === 'table' ? value : '')} options={[{value: 'cards', name: 'Cards'}, {value: 'table', name: 'Table'}]} />}
        </div>
        {groups.length > 1 && (
          <Chips label="Kind">
            <Chip on={!kind} count={all.length} onClick={() => set('kind', '')}>All</Chip>
            {groups.map(g => <Chip key={g.name} on={kind === g.name} count={g.count} onClick={() => set('kind', kind === g.name ? '' : g.name)}>{g.name}</Chip>)}
          </Chips>
        )}
        {broken.length > 0 && <Failed error="The engine could not rank these items." retry={() => broken.forEach(gains.again)} />}
        <p role="status" className={css.count}>
          {num(list.length)} {weapon ? 'weapon' : 'item'}{list.length === 1 ? '' : 's'}{waiting ? '. Trying each one on your build' : ready ? `, ${num(better)} raise${better === 1 ? 's' : ''} your DPS.` : '.'}{ready && gear.gems.length + gear.affixes.length > 0 && ' Your gems and affixes move over with a swap.'}
        </p>
        {!list.length ? <Empty text={`No ${weapon ? 'weapon' : 'item'} fits all of that.`}><Button onClick={clear}>Clear the filters</Button></Empty>
          : waiting ? <div className={css.waiting} />
            : table ? <Table old={old} list={list.slice(0, shown)} chosen={chosen} onPick={look} hand={slot.on === 'weapon' || slot.on === 'offhand'} armor={slot.on === 'armor'} />
              : (
                <div className={css.cards} data-old={old}>
                  {list.slice(0, shown).map(c => (
                    <button key={c.id} type="button" className={css.card} aria-pressed={c === chosen} onClick={() => look(c)}>
                      <span className={css.shot}><Sprite icon={c.icon} name={c.name} size={48} bare /></span>
                      <span className={css.text}><b>{c.name}</b><span>{c.item ? `${c.kind}, ${c.mod}` : c.note}</span>{c.doubt && <em>{c.doubt.short}</em>}</span>
                      <Change choice={c} />
                      {!c.doubt && c.gain! > 0 && <span className={css.bar} style={{width: `${c.gain! / most * 100}%`}} />}
                    </button>
                  ))}
                </div>
              )}
        {!waiting && list.length > shown && <div className={css.more}><Button onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, list.length - shown)} more</Button></div>}
      </div>
      {narrow ? open && chosen && <Sheet title={chosen.name} over={slot.label} onClose={() => setOpen(false)} foot={<ResultBar slim />}>{details}</Sheet>
        : <section aria-label="Details" className={css.side}>{!waiting && details}<Link to={back} className={css.back}>Back to gear</Link></section>}
    </div>
  );
}

const Change = ({choice: {worn, gain, doubt}}: {choice: Choice}) => (
  <span className={doubt ? `${css.gain} ${css.unsure}` : css.gain}>{worn ? 'In build' : gain === undefined ? null : <><Gain value={gain} /><span className="sr"> DPS</span></>}</span>
);

function Table({old, list, chosen, onPick, hand, armor}: {old?: boolean; list: Choice[]; chosen?: Choice; onPick: (choice: Choice) => void; hand: boolean; armor: boolean}) {
  const cell = (value?: number | null) => value ?? '–';
  return (
    <div className={css.box} data-old={old}>
      <table className={css.table}>
        <thead><tr><th colSpan={2} scope="col">Name</th>{hand || armor ? <>{hand && <th scope="col" className={css.left}>Kind</th>}<th scope="col">{hand ? 'Damage' : 'Armor'}</th><th scope="col">{hand ? 'Speed' : 'Toughness'}</th></> : <th scope="col" className={css.left}>What it does</th>}<th scope="col">DPS</th></tr></thead>
        <tbody>
          {list.map(c => (
            <tr key={c.id} data-on={c === chosen || undefined} onClick={() => onPick(c)}>
              <td><Sprite icon={c.icon} name={c.name} size={40} bare /></td>
              <th scope="row"><button type="button" aria-pressed={c === chosen}><b>{c.name}</b><span>{c.mod}</span></button></th>
              {hand || armor ? <>{hand && <td className={css.left}>{c.kind}</td>}<td>{cell(hand ? c.item?.damage : c.item?.armor)}</td><td>{cell(hand ? c.item?.speed : c.item?.toughness)}</td></> : <td className={css.does}>{c.note}</td>}
              <td><Change choice={c} />{c.doubt && <em>{c.doubt.short}</em>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Details({choice, now, added, onAdd, onOff, facts}: {choice: Choice; now: number | null; added: boolean; onAdd: () => void; onOff: () => void; facts?: React.ReactNode}) {
  const {name, icon, kind, mod, gain, worn, doubt, note} = choice;
  return (
    <div className={css.details}>
      <div className={css.top}><Sprite icon={icon} name={name} size={144} bare /><h3 className="wide">{name}</h3><span>{choice.item ? `${kind}, ${mod}` : mod}</span></div>
      <div className={css.body}>
        {worn ? <><p className={css.worn}>This is in your build.</p><Button wide onClick={onOff}>Take off</Button></> : <>
          {gain !== undefined && now !== null && <p className={css.change}><b className="wide"><Gain value={gain} /></b> DPS, from {num(now)} to {num(now + gain)}</p>}
          <Button kind="main" wide onClick={onAdd}>{added ? 'Take it out' : 'Add to build'}</Button>
        </>}
        {doubt && <p className={css.doubt}><b>{doubt.title}</b> {doubt.text}</p>}
        {facts ?? <p>{note}. You can change its parts and what they are made of in the gear step, in Advanced.</p>}
      </div>
    </div>
  );
}

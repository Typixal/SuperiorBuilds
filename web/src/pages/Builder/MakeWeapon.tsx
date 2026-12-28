import {useMemo, useState, type FocusEvent, type PointerEvent, type ReactNode} from 'react';
import {extrasOf, fixedIn, mainMaterial, materialText, partName, partsIcon, partsName, placesIn, samePart, shapeOf, shapesOf, withStuff, type PlaceIn} from '../../data/parts';
import {equipParts, materialsFor, withMaterial} from '../../engine/logic.js';
import type {Build, Catalog, Material, Part, Place} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useCompare} from '../../state/useCompare';
import {useGains, type Ranking} from '../../state/useGains';
import {Button} from '../../ui/Button';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Select} from '../../ui/Select';
import {Sprite} from '../../ui/Sprite';
import {moveFocus} from './arrows';
import {adds, DEFAULT_MATERIAL, partsRanking, shapeNote, shapeRanking} from './choices';
import css from './MakeWeapon.module.css';
import {handRows} from './results';
import {gearIn, type Slot} from './slots';
import {baseKey, baseName, baseRow, materialTiles, optionKey, partRow, partWholes, shapeGroups, shapeKinds, type Make, type PartOption} from './weapon';

type Hand = Slot & {on: 'weapon' | 'offhand'};

/** Chooses between a modular weapon and a finished one. It changes nothing in the build. */
export const KindSwitch = ({slot, make, onMake}: {slot: Slot; make: Make; onMake: (make: Make) => void}) => (
  <div role="group" aria-label="Kind of weapon" className={css.kinds}>
    <button type="button" aria-pressed={make !== 'ready'} onClick={() => { if (make === 'ready') onMake('shape'); }}>Modular</button>
    <button type="button" aria-pressed={make === 'ready'} data-open={make === 'ready' ? '' : undefined} onClick={() => onMake('ready')}>{slot.on === 'weapon' ? 'Ready-made' : 'Shields and items'}</button>
  </div>
);

export const DpsNote = () => <span className={css.quiet} title="Damage per second: average damage over one minute of steady fighting.">Numbers show the change in DPS</span>;

/** What the player points at: a weapon that is not there yet. `text` says what matters about it. */
type Look = {id: string; whole: Part; text: string; gain?: number};
type Step = Exclude<Make, 'ready'>;
const NAMES: Record<Step, string> = {shape: 'Shape', material: 'Material', parts: 'Parts'};

/** Makes a weapon in three steps: its shape, its material and its parts. Each choice goes on at once. */
export function MakeWeapon({slot, build, catalog, make, onMake, advanced}: {slot: Hand; /** With what is on trial. */ build: Build; catalog: Catalog; make: Step; /** `move` takes the focus along, for a button that goes away. */ onMake: (make: Make, move?: boolean) => void; advanced: boolean}) {
  const {tryNext} = useBuild(), whole = gearIn(build, slot).parts, [picked, setPicked] = useState<{step: Step; id: string} | null>(null);
  // For a weapon that has no shape yet.
  const [stuff, setStuff] = useState(DEFAULT_MATERIAL);
  const shape = whole && shapeOf(catalog, whole), places = useMemo(() => whole ? placesIn(catalog, whole) : [], [catalog, whole]), material = catalog.materials.find(m => m.id === (whole ? mainMaterial(catalog, whole) : stuff));
  const fixed = useMemo(() => whole && advanced ? fixedIn(catalog, whole) : [], [catalog, whole, advanced]), on = slot.on, filled = places.filter(p => p.part);

  const shapes = shapeRanking(catalog, on, whole ? undefined : stuff), all: Place = {kind: 'material', on, path: [], whole: true}, parts = partsRanking('parts', on, now => now ? partWholes(catalog, now, placesIn(catalog, now)) : {});
  // The base has no other part of its kind in Simple, so its choices are ranked apart, after the rest.
  const bases = partsRanking('bases', on, now => now ? Object.fromEntries(baseRow(catalog, now, undefined).map(o => [baseKey(o.id!), o.whole])) : {}), more = make === 'parts' && advanced && !!whole;
  const ofPart = (p: PlaceIn): Place => ({kind: 'material', on, path: p.path}), ranking: Ranking | null = make === 'shape' ? shapes : !whole ? null : make === 'material' ? all : parts;
  const gains = useGains(build, [...(ranking ? [ranking] : []), ...(more ? [bases, ...[...filled, ...fixed].map(ofPart)] : [])]);
  // With a new weapon in the slot, the numbers of the last one say nothing about it.
  const found = ranking && gains.all(`${slot.key} ${make}`, [ranking]), now = more && found ? {...found.gains[0], ...gains.all(`${slot.key} bases`, [bases])?.gains[0]} : found?.gains[0], old = found?.old || undefined, broken = ranking && gains.error(ranking);

  const put = (next: Part) => (b: Build) => equipParts(gearIn(b, slot), structuredClone(next));
  function choose(id: string, next: Part, label: string) {
    setPicked({step: make, id});
    if (!samePart(next, whole)) tryNext(put(next), label, {key: `${slot.key} made ${make} ${id}`});
  }
  /** What makes something a choice: pointing at it or moving to it shows it in the box, and pressing it puts it on. */
  const choice = (id: string, chosen: boolean, press: () => void, stop: boolean) => ({
    type: 'button' as const, 'data-choice': '', 'aria-pressed': chosen, 'data-shown': picked?.step === make && picked.id === id || undefined, tabIndex: stop ? 0 : -1, onClick: press,
    // Not on enter: a list that scrolls under a still mouse would change the box.
    onPointerMove: (event: PointerEvent) => { if (event.pointerType !== 'touch' && !(picked?.step === make && picked.id === id)) setPicked({step: make, id}); },
    onFocus: (event: FocusEvent) => { if (event.target.matches(':focus-visible')) setPicked({step: make, id}); },
  });
  const change = (id: string, chosen: boolean) => <span className={css.change}>{chosen ? <b>On now</b> : now?.[id] === undefined ? <span className={css.quiet}>…</span> : <><Gain value={now[id]} /><span className="sr"> DPS</span></>}</span>;
  /** One choice can be reached with Tab, and the arrow keys lead to the others. */
  const stopAt = (ids: string[], chosen?: string) => picked?.step === make && ids.includes(picked.id) ? picked.id : chosen && ids.includes(chosen) ? chosen : ids[0];

  const steps: [Step, ReactNode, boolean][] = [['shape', shape?.weapon.name ?? (whole ? 'Other' : 'Not chosen'), false], ['material', material?.name.trim(), false], ['parts', !whole ? 'After the shape' : places.length ? `${filled.length} of ${places.length}` : 'None', !whole]];
  const next: Step | null = make === 'shape' ? 'material' : make === 'parts' ? null : whole ? 'parts' : 'shape';
  const view = {catalog, build, whole, now, old, choice, change, stopAt, choose};
  let look: Look | null = null;
  if (picked?.step === make) look = make === 'shape' ? lookAtShape(catalog, whole, stuff, picked.id) : make === 'material' ? whole && lookAtMaterial(catalog, whole, picked.id) : whole && lookAtPart(catalog, whole, places, picked.id);
  if (look) look.gain = now?.[look.id];
  return (
    <>
      <div role="group" aria-label="Weapon steps" className={css.steps}>
        {steps.map(([id, value, off]) => <button key={id} type="button" aria-pressed={id === make} data-open={id === make ? '' : undefined} disabled={off} onClick={() => onMake(id)}><span>{NAMES[id]}</span> <b>{value}</b></button>)}
      </div>
      {broken && <Failed error="The engine could not work out these numbers." retry={() => gains.again(ranking)} />}
      {make === 'shape' ? <Shapes {...view} stuff={stuff} />
        : make === 'material' ? <Materials {...view} stuff={stuff} onStuff={setStuff} />
          : <Parts {...view} places={places} fixed={fixed} stuffOf={advanced ? place => gains.of(ofPart(place)) ?? {} : undefined} />}
      <Box key={slot.key} {...{slot, build, catalog, whole, look, material}} put={look && put(look.whole)} old={old}>
        {next && <button type="button" onClick={() => onMake(next, true)}>Next: {next}</button>}
      </Box>
    </>
  );
}

type View = {
  catalog: Catalog; build: Build; whole: Part | null; now?: Record<string, number>; old?: boolean;
  choice: (id: string, chosen: boolean, press: () => void, stop: boolean) => object; change: (id: string, chosen: boolean) => ReactNode;
  stopAt: (ids: string[], chosen?: string) => string | undefined; choose: (id: string, next: Part, label: string) => void;
};

function lookAtShape(catalog: Catalog, whole: Part | null, stuff: string, id: string): Look {
  const next = shapesOf(catalog, whole, stuff)[id]!, main = mainMaterial(catalog, next);
  return {id, whole: whole && shapeOf(catalog, whole)?.weapon.id === id ? whole : next, text: materialText(catalog.materials.find(m => m.id === main)!)};
}
const lookAtMaterial = (catalog: Catalog, whole: Part, id: string): Look => ({id, whole: withMaterial(catalog, whole, id), text: materialText(catalog.materials.find(m => m.id === id)!)});
function lookAtPart(catalog: Catalog, whole: Part, places: PlaceIn[], id: string): Look | null {
  for (const place of places) {
    const option = partRow(catalog, whole, place, undefined).find(o => optionKey(place, o.id) === id);
    if (option) return {id, whole: option.whole, text: option.id ? `${option.name}: ${option.does}.` : `No ${place.name.toLowerCase()}.`};
  }
  const base = baseRow(catalog, whole, undefined).find(o => baseKey(o.id!) === id);
  if (base) return {id, whole: base.whole, text: `${base.name}: ${base.does}.`};
  return null;
}

function Shapes({catalog, build, whole, now, old, stuff, choice, change, stopAt, choose}: View & {stuff: string}) {
  const [text, setText] = useState(''), [kind, setKind] = useState('');
  const classes = build.classes.flatMap(pick => catalog.classes.find(c => c.id === pick.id)?.name ?? []), groups = shapeGroups(catalog, classes, now, text, kind);
  const here = whole ? shapeOf(catalog, whole)?.weapon.id : undefined, stop = stopAt(groups.flatMap(g => g.list.map(w => w.id)), here), wholes = useMemo(() => shapesOf(catalog, whole, stuff), [catalog, whole, stuff]);
  const clear = () => { setText(''); setKind(''); };
  return (
    <>
      <div className={css.find}>
        <Field search label="Shape or class" placeholder="Shape or class" value={text} onChange={setText} />
        <Select label="Kind" value={kind} onChange={setKind} options={[{value: '', name: 'All kinds'}, ...shapeKinds(catalog).map(name => ({value: name, name}))]} />
      </div>
      {!groups.length && <div className={css.none}><p>No shape matches.</p><Button kind="quiet" onClick={clear}>Show all again</Button></div>}
      <div role="group" aria-label="Shapes" className={css.list} data-old={old} hidden={!groups.length} onKeyDown={moveFocus}>
        {groups.map(({name, list}) => (
          <section key={name} role="group" aria-label={name}>
            <h4>{name}</h4>
            <div className={css.pairs}>
              {list.map(w => (
                <button key={w.id} {...choice(w.id, w.id === here, () => { if (w.id !== here) choose(w.id, wholes[w.id]!, partsName(catalog, wholes[w.id]!)); }, w.id === stop)} className={css.line}>
                  <span><b>{w.name}</b> <span>{shapeNote(w)}</span></span> {change(w.id, w.id === here)}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

function Materials({catalog, whole, now, old, stuff, onStuff, choice, change, stopAt, choose}: View & {stuff: string; onStuff: (id: string) => void}) {
  const [basic, setBasic] = useState(false), tiles = useMemo(() => materialTiles(catalog, whole, now, basic, stuff), [catalog, whole, now, basic, stuff]), stop = stopAt(tiles.map(t => t.id), tiles.find(t => t.on)?.id);
  const best = adds(tiles[0]?.gain) ? tiles[0]!.id : null;
  function press({id}: Material) {
    if (!whole) onStuff(id);
    const next = whole && withMaterial(catalog, whole, id) as Part;
    if (next) choose(id, next, partsName(catalog, next));
  }
  return (
    <>
      <div className={css.about}>
        <span className={css.quiet}>Used for every part. Harder materials usually hit harder.</span>
        <button type="button" className={css.basic} aria-pressed={basic} onClick={() => setBasic(!basic)}>Basic Minecraft only</button>
      </div>
      <div role="group" aria-label="Materials" className={`${css.list} ${css.tiles}`} data-old={old} onKeyDown={moveFocus}>
        {tiles.map(m => (
          <button key={m.id} {...choice(m.id, m.on, () => press(m), m.id === stop)} className={css.tile}>
            <span className={css.pic}><Sprite icon={m.icon} name={m.name} size={40} bare /></span> <span className={css.what}>{m.name}</span> {whole ? change(m.id, m.on) : m.on && <span className={css.change}><b>Chosen</b></span>}
            {m.id === best && !m.on && <> <span className={css.best}>Best</span></>}
          </button>
        ))}
      </div>
    </>
  );
}

function Parts({catalog, whole, now, old, places, fixed, stuffOf, choice, change, stopAt, choose}: View & {places: PlaceIn[]; /** In Advanced: the parts that belong to the shape. */ fixed: PlaceIn[]; /** In Advanced: what each material would do for the part in a place. */ stuffOf?: (place: PlaceIn) => Record<string, number>}) {
  const rows = useMemo(() => places.map(place => ({place, options: partRow(catalog, whole!, place, now)})), [catalog, whole, places, now]), bases = useMemo(() => stuffOf ? baseRow(catalog, whole!, now) : [], [catalog, whole, !stuffOf, now]);
  const stop = stopAt([...rows.flatMap(({place, options}) => options.map(o => optionKey(place, o.id))), ...bases.map(o => baseKey(o.id!))]);
  const line = (id: string, o: PartOption, label: string) => <button key={id} {...choice(id, o.on, () => { if (!o.on) choose(id, o.whole, label); }, id === stop)} className={css.line}><span><b>{o.name}</b> <span>{o.does}</span></span> {change(id, o.on)}</button>;
  const none = !rows.length && <p className={css.none}>This shape has no parts to choose.</p>;
  if (none && !fixed.length) return none;
  return (
    <div role="group" aria-label="Weapon parts" className={css.list} data-old={old} onKeyDown={moveFocus}>
      {none}
      {rows.map(({place, options}) => (
        <section key={optionKey(place, null)} role="group" aria-label={place.name}>
          <h4>{place.name} <span>{place.part ? partName(catalog, place.part.id) : 'None'}</span></h4>
          {stuffOf && place.part && <Stuff {...{catalog, whole: whole!, place, choose}} part={place.part} gains={stuffOf(place)} />}
          <div className={css.pairs}>
            {options.map(o => line(optionKey(place, o.id), o, o.id ? o.name : `no ${place.name.toLowerCase()}`))}
          </div>
        </section>
      ))}
      {stuffOf && fixed.map(place => {
        const other = !place.path.length && bases.length > 1, name = other ? baseName(place.part!.id) : place.name;
        return (
          <section key={`fixed ${place.path}`} role="group" aria-label={name}>
            <h4>{name} <span>{other ? place.name : 'Part of the shape'}</span></h4>
            <Stuff {...{catalog, whole: whole!, place, choose}} part={place.part!} gains={stuffOf(place)} />
            {other && <div className={css.pairs}>{bases.map(o => line(baseKey(o.id!), o, o.name))}</div>}
          </section>
        );
      })}
    </div>
  );
}

/** What one part is made of. */
function Stuff({catalog, whole, place, part, gains, choose}: {catalog: Catalog; whole: Part; place: PlaceIn; part: Part; gains: Record<string, number>; choose: View['choose']}) {
  const main = mainMaterial(catalog, whole), able: Material[] = materialsFor(catalog, part.id), usual = part !== shapeOf(catalog, whole)?.part && able.some(m => m.id === main);
  const worth = ({id}: Material) => gains[id] ?? -Infinity, others = able.filter(m => m.id !== main || !usual).sort((a, b) => Math.round(worth(b)) - Math.round(worth(a)) || a.name.localeCompare(b.name));
  const write = (m: Material) => { const gain = Math.round(gains[m.id] ?? NaN); return `${m.name.trim()}${gain && m.id !== part.material ? `, ${gain > 0 ? '+' : '-'}${num(Math.abs(gain))}` : ''}`; };
  function pick(id: string) {
    const next = withStuff(whole, place.path, id || main), name = able.find(m => m.id === (id || main))!.name.trim();
    choose(optionKey(place, part.id), next, `${name} ${partName(catalog, part.id)}`);
  }
  return (
    <div className={css.stuff}>
      <span aria-hidden="true">Material of this part</span>
      <Select label={`Material of this part: ${place.name}`} value={part.material === main && usual ? '' : part.material} onChange={pick} options={[...(usual ? [{value: '', name: 'Same as the weapon'}] : []), ...others.map(m => ({value: m.id, name: write(m)}))]} />
    </div>
  );
}

/** The whole weapon, or what it would be with the choice that is looked at. */
function Box({slot, build, catalog, whole, look, material, put, old, children}: {slot: Hand; build: Build; catalog: Catalog; whole: Part | null; look: Look | null; material?: Material; put: ((build: Build) => void) | null; old?: boolean; children: ReactNode}) {
  const other = look && !samePart(look.whole, whole) ? look : null, shown = other?.whole ?? whole, name = shown && partsName(catalog, shown);
  const {was, now} = useCompare(build, other ? `${slot.key} made ${JSON.stringify(other.whole)}` : '', put ?? (() => {}));
  const text = look?.text ?? (material && materialText(material));
  return (
    <section aria-label="About this weapon" aria-live="polite" className={css.box}>
      {shown ? (
        <>
          <div className={css.top}>
            <span className={css.shot}><Sprite icon={partsIcon(catalog, shown)} name={name!} size={48} bare /></span>
            <div className={css.name}><h4 className="wide">{name}</h4><span>{extrasOf(catalog, shown).join(', ') || 'No other parts'}</span></div>
            <p className={other && old ? `${css.total} ${css.dim}` : css.total}><b className="wide">{!other ? was ? num(was.report.dps) : '…' : other.gain === undefined ? '…' : <Gain value={other.gain} />}</b> DPS</p>
          </div>
          <p className={css.text}>{text}</p>
          <dl className={css.rows}>
            {handRows(slot.on, (other && now) || was, other && now ? was : null).map(({name, now, was, better}) => (
              <div key={name}><dt>{name}</dt><dd>{was !== undefined && <>{was} <span aria-label="to">→</span> </>}<b className={was === undefined ? undefined : better ? css.up : css.down}>{now}</b></dd></div>
            ))}
          </dl>
        </>
      ) : <><p className={css.text}>{text}</p><p className={css.quiet}>Choose a shape to put a weapon on. Point at one to see what it does.</p></>}
      {children}
    </section>
  );
}

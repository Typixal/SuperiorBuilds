// What Advanced adds to the gear step: affixes, gems, enchantments, the parts of a weapon, and the number of curio slots.
import {useState} from 'react';
import {ItemFacts} from './ItemFacts';
import type {Worn} from '../../data/gear';
import {addSlot, freshPart, materialsFor, partAt, partRows, removeSlot, setPart, slotGroups, withMaterial} from '../../engine/logic.js';
import type {Affix, Build, Catalog, Gear, Gem, Part, PartKind} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useGains} from '../../state/useGains';
import {Button} from '../../ui/Button';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {Panel} from '../../ui/Panel';
import {Select} from '../../ui/Select';
import {MADE} from './choices';
import {Choose, type Option} from './Choose';
import css from './GearExtras.module.css';
import {gearIn, plain, type Slot} from './slots';

// The rarity that was chosen last, for the next gem or affix.
let lastRarity = 'mythic';

type Props = {build: Build; catalog: Catalog; slot: Slot; worn: Worn | null};

function useItem({build, catalog, slot}: Props) {
  const {build: kept, trial, change} = useBuild();
  // An affix on trial is ranked against the item without it, but an item on trial counts as put on.
  const base = trial?.key?.startsWith(`${slot.key} item `) ? build : kept!;
  const edit = (to: (gear: Gear) => void) => change(b => to(gearIn(b, slot)));
  return {base, catalog, slot, gear: gearIn(base, slot), edit};
}

/** The affixes and gems, beside the item. */
export function Upgrading(all: Props) {
  const props = useItem(all);
  return (
      <div className={css.pair}>
        {all.worn ? <><Upgrades {...props} of="affixes" /><Upgrades {...props} of="gems" /></> : <><Panel tight title="Affixes to add"><p className={css.quiet}>Put an item here first.</p></Panel><Panel tight title="Gems"><p className={css.quiet}>Put an item here first.</p></Panel></>}
      </div>
  );
}

/** What the player changes less often, below. */
export function MoreExtras(all: Props) {
  const props = useItem(all), {slot, gear, edit} = props, {worn, catalog} = all, hand = slot.on === 'weapon' || slot.on === 'offhand';
  return (
    <>
      {gear.parts ? <Parts {...props} whole={gear.parts} /> : hand && (
        <Panel tight title="Weapon parts">
          <p className={css.quiet}>You can also build a weapon from parts and choose what each part is made of.</p>
          <Button wide to={`/build/gear/browse?slot=${slot.key}&kind=${encodeURIComponent(MADE)}`}>Choose a weapon made of parts</Button>
        </Panel>
      )}
      {worn && <div className={css.stack}>
        <Enchantments {...props} />
        <Panel tight title={`About ${worn.name}`}>
          {worn.item ? <ItemFacts item={worn.item} catalog={catalog} /> : <p className={css.quiet}>This weapon is made of parts.</p>}
          <button type="button" className={css.add} onClick={() => edit(g => { g.item = ''; g.parts = null; })}>Take off</button>
        </Panel>
      </div>}
    </>
  );
}

type Props2 = {base: Build; catalog: Catalog; slot: Slot; gear: Gear; edit: (to: (gear: Gear) => void) => void};

/** What a gem does in each kind of item, by rarity. */
const gemTexts = (gem: Gem, rarities: string[]) => Object.fromEntries(rarities.flatMap(r => {
  const lines = gem.bonuses.flatMap(b => { const does = b.attrs.map(a => a.text[r]).filter(Boolean); return does.length ? [`${b.on}: ${does.join(', ')}`] : []; });
  return lines.length ? [[r, lines.join('. ')]] : [];
}));

/** The affixes or the gems of an item, and the best ones to add. */
function Upgrades({base, catalog, slot, gear, edit, of}: Props2 & {of: 'affixes' | 'gems'}) {
  const {trial, tryIt, drop, keep} = useBuild(), [choosing, setChoosing] = useState(false), [rarity, setRarity] = useState(lastRarity), [open, setOpen] = useState(-1);
  const gems = of === 'gems', kind = gems ? 'gem' : 'affix', place = {kind, on: slot.on, n: slot.n, rarity} as const, mine = gear[of];
  const gains = useGains(gems ? null : base, [place]).of(place), all: (Affix | Gem)[] = catalog[of];
  const textsOf = (x: Affix | Gem) => 'bonuses' in x ? gemTexts(x, catalog.rarities) : x.text;
  // One item cannot have two affixes that raise the same stat in the same way.
  const clash = (a: Affix) => mine.some(m => { const o = catalog.affixes.find(k => k.id === m.id); return o && (o.id === a.id || (o.attr === a.attr && o.op === a.op)); });
  const best = gems || !gains ? [] : catalog.affixes.filter(a => gains[a.id]! >= 0.5 && a.text[rarity] && !clash(a)).sort((a, b) => gains[b.id]! - gains[a.id]!).slice(0, 3);
  const only = !gems && !mine.length && best.length > 0;
  const add = (id: string) => (g: Gear) => { g[of].push({id, rarity}); }, keyOf = (id: string) => `${slot.key} ${kind} ${id}`;
  function attempt({id, name}: Affix) {
    if (trial?.key === keyOf(id)) return drop();
    if (trial && !trial.key?.startsWith(keyOf(''))) keep();
    tryIt(b => add(id)(gearIn(b, slot)), name, {key: keyOf(id)});
  }
  const stone = (r: string) => <i className={css.stone} style={{background: `var(--${r})`}} />;
  return (
    <Panel tight title={gems ? 'Gems' : only ? 'Affixes to add' : 'Affixes'}>
      {mine.length > 0 ? (
        <ul className={css.mine}>
          {mine.map((m, n) => {
            const x = all.find(k => k.id === m.id), name = x?.name ?? m.id;
            return (
              <li key={n}>
                <button type="button" className={css.line} aria-expanded={open === n} onClick={() => setOpen(open === n ? -1 : n)}>{stone(m.rarity)}<span><b>{name}</b><span>{plain(m.rarity)}</span></span><Icon name="down" size={16} /></button>
                {open === n && (
                  <div className={css.open}>
                    <span className={css.quiet}>{x && textsOf(x)[m.rarity] || 'No number for this rarity.'}</span>
                    <Select label={`Rarity of ${name}`} value={m.rarity} onChange={value => edit(g => { g[of][n]!.rarity = value; })} options={catalog.rarities.map(value => ({value, name: plain(value)}))} />
                    <button type="button" className={css.add} aria-label={`Remove ${name}`} onClick={() => { setOpen(-1); edit(g => { g[of].splice(n, 1); }); }}>Remove</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : !only && <p className={css.quiet}>{gems ? 'No gems in this item.' : 'No affixes on this item.'}</p>}
      {best.length > 0 && (
        <div className={css.best}>
          {!only && <h4>Affixes to add</h4>}
          {best.map(a => (
            <button key={a.id} type="button" aria-pressed={trial?.key === keyOf(a.id)} aria-label={`${trial?.key === keyOf(a.id) ? 'Undo' : 'Try'} ${a.name}, ${a.text[rarity]}, ${Math.round(gains![a.id]!)} DPS`} onClick={() => attempt(a)}>
              {stone(rarity)}<span><b>{a.name}</b><span>{a.attr}</span></span><Gain value={gains![a.id]!} />
            </button>
          ))}
        </div>
      )}
      <button type="button" className={css.add} onClick={() => setChoosing(true)}>{gems ? 'Add a gem' : 'Add an affix'}</button>
      {choosing && <Choose title={`${gems ? 'Add a gem' : 'Add an affix'}: ${slot.label}`} rank={{build: base, place}} options={all.map((x): Option => ({id: x.id, name: x.name, text: '', texts: textsOf(x)}))}
        rarity={{all: catalog.rarities, value: rarity, onChange: value => { lastRarity = value; setRarity(value); }}} onPick={id => { setChoosing(false); edit(add(id)); }} onClose={() => setChoosing(false)} />}
    </Panel>
  );
}

function Enchantments({catalog, gear, edit}: Props2) {
  const [choosing, setChoosing] = useState(false);
  return (
    <Panel tight title="Enchantments">
      {gear.enchants.length > 0 ? (
        <ul className={css.enchants}>
          {gear.enchants.map((e, n) => {
            const x = catalog.enchants.find(k => k.id === e.id), name = x?.name ?? e.id;
            const set = (level: number) => edit(g => { if (level) g.enchants[n]!.level = level; else g.enchants.splice(n, 1); });
            return (
              <li key={e.id}>
                <span><b>{name}</b>{x && <span className={css.quiet}>{x.text}</span>}</span>
                <Counter value={e.level} name={name} least={1} most={255} onChange={set} />
                <button type="button" className={css.step} aria-label={`Remove ${name}`} onClick={() => set(0)}><Icon name="close" size={16} /></button>
              </li>
            );
          })}
        </ul>
      ) : <p className={css.quiet}>No enchantments on this item.</p>}
      <button type="button" className={css.add} onClick={() => setChoosing(true)}>Add an enchantment</button>
      {choosing && <Choose title="Add an enchantment" options={catalog.enchants.filter(e => !gear.enchants.some(x => x.id === e.id)).map(e => ({id: e.id, name: e.name, text: `Up to level ${e.max}. ${e.text}`}))}
        onPick={id => { setChoosing(false); edit(g => { g.enchants.push({id, level: catalog.enchants.find(e => e.id === id)!.max}); }); }} onClose={() => setChoosing(false)} />}
    </Panel>
  );
}

function Counter({value, name, least = 0, most = Infinity, onChange}: {value: number; name: string; least?: number; most?: number; onChange: (value: number) => void}) {
  return (
    <span className={css.counter}>
      <button type="button" className={css.step} aria-label={`${name}: less`} disabled={value <= least} onClick={() => onChange(value - 1)}><Icon name="minus" size={16} /></button>
      <output>{value}</output>
      <button type="button" className={css.step} aria-label={`${name}: more`} disabled={value >= most} onClick={() => onChange(value + 1)}><Icon name="plus" size={16} /></button>
    </span>
  );
}

type RowOfParts = {name: string; path: string[]; depth: number; part?: Part; fits: string[]};
const partText = (kind?: PartKind) => kind?.attrs.length ? `Changes ${[...new Set(kind.attrs.map(a => a[0].toLowerCase()))].join(', ')}` : 'No stats of its own';

/** The parts of a weapon, and what each is made of. */
function Parts({base, catalog, slot, edit, whole}: Props2 & {whole: Part}) {
  const [asking, setAsking] = useState<{what: 'part' | 'material' | 'all'; row?: RowOfParts} | null>(null), rows: RowOfParts[] = partRows(catalog, whole);
  const nameOf = (id: string) => catalog.parts[id]?.name ?? id, {what, row} = asking ?? {}, close = () => setAsking(null);
  const parts = (ids: string[]): Option[] => ids.map(id => ({id, name: nameOf(id), text: partText(catalog.parts[id])}));
  const stuff = (row?.part && what === 'material' ? materialsFor(catalog, row.part.id) : catalog.materials) as Catalog['materials'];
  const materials = stuff.map((m): Option => ({id: m.id, name: m.name.trim(), icon: m.icon, text: `Hardness ${m.hardness}, density ${m.density}, flexibility ${m.flexibility}`}));
  function done(id: string) {
    close();
    edit(g => {
      if (what === 'all') g.parts = withMaterial(catalog, g.parts, id);
      else if (what === 'material') partAt(g.parts, row!.path).material = id;
      else if (row!.path.length) setPart(catalog, g.parts, row!.path, id);
      else g.parts = freshPart(catalog, id, g.parts!.material);
    });
  }
  return (
    <Panel tight title="Weapon parts">
      <ol className={css.parts}>
        {rows.map(r => (
          <li key={r.path.join('.')} style={{paddingLeft: r.depth * 10}}>
            <span className={css.quiet}>{r.name}</span>
            <button type="button" aria-label={`${r.name}: ${r.part ? nameOf(r.part.id) : 'empty'}`} onClick={() => setAsking({what: 'part', row: r})}>{r.part ? nameOf(r.part.id) : 'Empty'}</button>
            {r.part && <button type="button" aria-label={`Material of ${nameOf(r.part.id)}: ${catalog.materials.find(m => m.id === r.part!.material)?.name.trim()}`} onClick={() => setAsking({what: 'material', row: r})}>{catalog.materials.find(m => m.id === r.part!.material)?.name.trim() ?? 'Material'}</button>}
          </li>
        ))}
      </ol>
      <Button wide onClick={() => setAsking({what: 'all'})}>One material for all</Button>
      <p className={css.quiet}>A new part keeps the material if it fits. Changing the base starts the weapon over.</p>
      {asking && (
        <Choose title={what === 'all' ? 'One material for all parts' : what === 'material' ? `Material: ${nameOf(row!.part!.id)}` : `Choose: ${row!.name}`}
          options={what === 'part' ? [...(row!.part && row!.path.length ? [{id: '', name: 'Nothing', text: 'Leaves this place empty.'}] : []), ...parts(row!.path.length ? row!.fits : catalog.roots)] : materials}
          {...(what !== 'part' && {rank: {build: base, place: {kind: 'material', on: slot.on, ...(what === 'all' ? {whole: true} : {path: row!.path})}}})} onPick={done} onClose={close} />
      )}
    </Panel>
  );
}

type SlotGroup = {slot: string; at: number[]; normal: number};
/** How many curio slots of each kind the build has. Rings, spells and upgrades in the game can give more. */
export function CurioSlots({catalog}: {catalog: Catalog}) {
  const {build, change} = useBuild(), groups: SlotGroup[] = slotGroups(build!, catalog.default_slots), known = new Set(groups.map(g => g.slot));
  const others = [...new Set(catalog.items.flatMap(i => i.slots))].filter(s => !known.has(s)).sort();
  return (
    <Panel tight title="Curio slots">
      <ul className={css.kinds}>
        {groups.map(({slot, at, normal}) => (
          <li key={slot}>
            <span>{plain(slot)}{at.length > normal && <span className={css.quiet}>{at.length - normal} more than the pack gives</span>}</span>
            <Counter value={at.length} name={`${plain(slot)} slots`} onChange={n => change(b => n > at.length ? addSlot(b, slot) : removeSlot(b, slot))} />
          </li>
        ))}
      </ul>
      {others.length > 0 && <Select label="Add another kind of slot" value="" onChange={slot => slot && change(b => addSlot(b, slot))} options={[{value: '', name: 'Add another kind of slot'}, ...others.map(value => ({value, name: plain(value)}))]} />}
    </Panel>
  );
}

import {num} from '../../ui/number';
import {Icon} from '../../ui/Icon';
import {Sprite} from '../../ui/Sprite';
import css from './Compare.module.css';
import type {Entry} from './entries';
import type {Worth} from './worth';

type Props = {list: Entry[]; /** Missing where there is no DPS to show. */ worth?: Map<string, Worth>; waiting: boolean; used?: Record<string, string[]>; onDrop: (entry: Entry) => void};

const NOTHING = '–';
function change(worth?: Worth): string {
  if (!worth) return NOTHING;
  if (worth.worn) return 'In build';
  const gain = worth.gain === undefined ? undefined : Math.round(worth.gain);
  return gain === undefined ? worth.none ?? NOTHING : `${gain > 0 ? '+' : gain < 0 ? '-' : '±'}${num(Math.abs(gain))}`;
}

/** Up to three entries side by side. */
export function Compare({list, worth, waiting, used, onDrop}: Props) {
  const factsOf = (e: Entry) => new Map(e.compare ?? e.facts), labels = [...new Set(list.flatMap(e => [...factsOf(e).keys()]))];
  return (
    <section aria-label="Compare" className={css.compare}>
      <div className={css.head}><h2 className="wide">Compare</h2>{list.length === 1 && <span>Pick another to compare with it.</span>}</div>
      <div className={css.columns}>
        {list.map(e => {
          const facts = factsOf(e);
          const rows = [...(worth ? [['DPS change', waiting ? '…' : change(worth.get(e.id))]] : []), ...labels.map(label => [label, facts.get(label) ?? NOTHING]), ...(used ? [['Ready builds', String(used[e.id]?.length || 'None')]] : [])];
          return (
            <div key={e.id} className={css.one}>
              <div className={css.name}><Sprite icon={e.icon} name={e.name} size={44} /><b>{e.name}</b><button type="button" aria-label={`Remove ${e.name}`} onClick={() => onDrop(e)}><Icon name="close" size={18} /></button></div>
              <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt> <dd>{value}</dd></div>)}</dl>
            </div>
          );
        })}
      </div>
    </section>
  );
}

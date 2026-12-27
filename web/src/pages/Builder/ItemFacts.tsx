import {itemText} from '../../data/gear';
import type {Catalog, Item} from '../../engine/types';
import css from './ItemFacts.module.css';

/** The numbers of an item, what it does, and where it comes from. */
export function ItemFacts({item, catalog}: {item: Item; catalog: Catalog}) {
  const text = itemText(item.text), set = catalog.sets.find(s => s.items.includes(item.id));
  const numbers = ([[item.damage, 'base damage'], [item.speed, 'speed'], [item.armor || null, 'armor'], [item.toughness || null, 'toughness'], [item.knockback ? `${item.knockback}%` : null, 'knockback resistance']] as const).filter(([value]) => value !== null);
  return (
    <div className={css.facts}>
      {numbers.length > 0 && <p className={css.numbers}>{numbers.map(([value, name]) => <span key={name}><b>{value}</b> {name}</span>)}</p>}
      {item.stats.length > 0 && <ul>{item.stats.map((s, n) => <li key={n}>{s.text}</li>)}</ul>}
      {text && <p className={css.text}>{text}</p>}
      {set && <div><h3>Part of a set</h3><p className={css.quiet}>{set.why}</p></div>}
      <div><h3>How to get it</h3><p className={css.quiet}>{item.sources.length ? item.sources.join(', ') : 'Not listed in the pack data'}</p></div>
    </div>
  );
}

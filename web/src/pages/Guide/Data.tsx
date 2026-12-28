import {Link} from 'react-router';
import type {ClassTexts} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {Failed} from '../../ui/Failed';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {useTerms} from '../../ui/useTerms';
import css from './Data.module.css';

/** From this many on, the names of the conflicts would hide the text. */
const MANY = 12;

/** Items with what they do and where they come from. */
export function Items({ids}: {ids: string[]}) {
  const {list: data, error, retry} = useList(lists.guides), say = useTerms()();
  if (error) return <Failed error={error} retry={retry} />;
  if (!data) return <p role="status">Loading the items</p>;
  return (
    <ul className={css.cards}>{ids.map(id => {
      const item = data.items[id];
      if (!item) return null;
      const stats = [item.damage !== null && `${num(item.damage)} damage`, item.speed !== null && `${item.speed} speed`, item.armor > 0 && `${num(item.armor)} armor`].filter(Boolean).join(', ');
      return (
        <li key={id}>
          <div className={css.head}><Sprite icon={item.icon} name={item.name} size={48} /><div><Link to={`/database/items?${new URLSearchParams({item: id})}`}>{item.name}</Link> <span>{[item.kind, stats].filter(Boolean).join(', ')}</span></div></div>
          <p>{say(item.text)}</p>
          <p className={css.quiet}><b>How to get it</b> {item.sources.join(' ')}</p>
        </li>
      );
    })}</ul>
  );
}

/** The keystones and the larger notables of one part of the passive tree. */
export function Tree({name}: {name: string}) {
  const {list: data, error, retry} = useList(lists.guides), say = useTerms()();
  if (error) return <Failed error={error} retry={retry} />;
  if (!data) return <p role="status">Loading the passives</p>;
  return (
    <ul className={css.cards}>{data.tree.filter(node => node.tree === name).map(node => (
      <li key={node.code}>
        <div className={css.head}>
          <Sprite icon={node.icon} name={node.name} size={48} />
          <div><Link to={`/database/passives?${new URLSearchParams({item: node.code})}`}>{node.name}</Link> <span>{node.keystone ? 'Keystone' : 'Notable'}{node.points > 0 && `, ${node.points} point${node.points === 1 ? '' : 's'}`}</span></div>
        </div>
        <p className={css.lines}>{say(node.text.replace(/^ +/gm, ''))}</p>
        {node.conflicts.length > 0 && <p className={css.quiet}>Conflicts with {node.conflicts.length < MANY ? node.conflicts.join(', ') : `${node.conflicts.length} other nodes`}</p>}
      </li>
    ))}</ul>
  );
}

export function PairOf({slug}: {slug: string}) {
  const {list: texts, error, retry} = useList(lists.texts), pair = texts?.pairs.find(p => p.slug === slug);
  if (error) return <Failed error={error} retry={retry} />;
  return pair ? <Pair pair={pair} /> : <p role="status">Loading the build</p>;
}

/** One of the five builds of two classes. */
export function Pair({pair}: {pair: ClassTexts['pairs'][number]}) {
  const {list: classes} = useList(lists.classes), say = useTerms()(), [a, b] = pair.classes;
  return (
    <div className={css.pair}>
      <p><b>{pair.tag}</b></p>
      <p className={css.links}>{pair.classes.map(id => {
        const card = classes?.find(c => c.id === id);
        return card && <Link key={id} to={`/classes/${id}`}><Sprite icon={card.icons[1] ?? null} name={card.name} size={30} bare />{card.name}</Link>;
      })}</p>
      <ul>{pair.why.map(text => <li key={text}>{say(text)}</li>)}</ul>
      <dl>
        <div><dt>Bosses</dt> <dd>{say(pair.bosses)}</dd></div>
        <div><dt>Weak spot</dt> <dd>{say(pair.weak)}</dd></div>
        <div><dt>Weapon</dt> <dd>{say(pair.weapon)}</dd></div>
        <div><dt>Choices</dt> <dd>{say(pair.choices)}</dd></div>
      </dl>
      <div className={css.stages}>{pair.stages.map(stage => <div key={stage.name}><h4>{stage.name}, {stage.points} points</h4> <ul>{stage.lines.map(line => <li key={line}>{line}</li>)}</ul></div>)}</div>
      <p className={css.more}><Link to={`/builds/${pair.slug}`}>See the build</Link> <Link to={`/guides/combos?a=${a}&b=${b}`}>See every link between them</Link></p>
    </div>
  );
}

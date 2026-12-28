import type {ClassCard} from '../../data/load';
import {linksBetween, partnersOf, type Partner} from '../../data/combos';
import {andList} from '../../data/ratings';
import {lists, useList} from '../../data/useList';
import {Button} from '../../ui/Button';
import {Failed} from '../../ui/Failed';
import {Icon} from '../../ui/Icon';
import {Panel} from '../../ui/Panel';
import {Select} from '../../ui/Select';
import {Sprite} from '../../ui/Sprite';
import {useAccent} from '../../ui/tint';
import {useAddress} from '../../ui/useAddress';
import {useTerms} from '../../ui/useTerms';
import {useTitle} from '../../ui/useTitle';
import css from './Combos.module.css';

/** What two classes do for each other. The address holds both. */
export function Combos() {
  useTitle('Class combos');
  const {params, set} = useAddress(), terms = useTerms();
  const {list: classes, error, retry} = useList(lists.classes), {list: texts, error: noTexts, retry: textsAgain} = useList(lists.texts), {list: numbers, error: noNumbers, retry: numbersAgain} = useList(lists.numbers);
  const known = (id: string | null) => texts && classes?.find(c => c.id === id), a = known(params.get('a')) ?? classes?.[0];
  const partners = a && texts && classes ? partnersOf(a.id, texts.classes, classes) : [], b = known(params.get('b')) ?? classes?.find(c => c.id === partners[0]?.id);
  useAccent(a?.color);
  const top = <><h1 className="wide">Class combos</h1><p className={css.about}>Choose two classes to see how they feed each other: what one puts on enemies, and what the other gets for it.</p></>;
  const failed = error || noTexts || noNumbers;
  if (failed) return <>{top}<Failed error={failed} retry={() => { if (error) retry(); if (noTexts) textsAgain(); if (noNumbers) numbersAgain(); }} /></>;
  if (!classes || !texts || !numbers || !a || !b) return <>{top}<p role="status" className={css.about}>Loading the classes</p></>;

  const pick = (first: string, second: string) => set({a: first, b: second}), options = classes.map(c => ({value: c.id, name: c.name}));
  const own = (c: ClassCard) => texts.classes[c.id]!, count = (c: ClassCard) => { const all = Object.keys(numbers.classes[c.id]!.skills).length; return `${all - own(c).named.length} of ${all} ${c.name} skills`; };
  const why = [own(a).pairs.find(([id]) => id === b.id)?.[1], own(b).pairs.find(([id]) => id === a.id)?.[1]].filter(text => text !== undefined);
  const ready = texts.pairs.find(p => p.classes.includes(a.id) && p.classes.includes(b.id));
  const both = [{from: a, to: b}, {from: b, to: a}].flatMap(({from, to}) => linksBetween(own(from), own(to)).map(link => ({...link, from, to})));
  const effects = [...new Set(both.map(l => l.effect))], shared = a.tags.filter(tag => b.tags.includes(tag)), all = [...new Set([...a.tags, ...b.tags])];
  const row = (list: Partner[]) => <div className={css.partners}>{list.map(p => {
    const c = classes.find(c => c.id === p.id)!;
    return <button key={p.id} type="button" aria-pressed={p.id === b.id} onClick={() => pick(a.id, p.id)}><Sprite icon={c.icons[1] ?? null} name={c.name} size={30} bare /><span><b>{c.name}</b>{p.lock && <> <small>{p.lock}</small></>}</span>{p.score > 0 && <> <i>{p.score}</i></>}</button>;
  })}</div>;
  const linked = partners.filter(p => p.score), others = partners.filter(p => !p.score), sayWhy = terms(), sayLinks = terms();
  return (
    <>
      {top}
      <div className={css.pick}>
        <Select named label="First class" options={options} value={a.id} onChange={id => pick(id, b.id)} />
        <button type="button" className={css.swap} aria-label="Swap the classes" onClick={() => pick(b.id, a.id)}><Icon name="swap" /></button>
        <Select named label="Second class" options={options} value={b.id} onChange={id => pick(a.id, id)} />
      </div>
      {[a, ...(a === b ? [] : [b])].filter(c => c.lock).map(c => <p key={c.id} className={css.lock}>{c.name}: {c.lock.toLowerCase()} in this version.</p>)}
      {a === b ? <p className={css.about}>Pick two different classes.</p> : <>
        {(why.length > 0 || ready) && <Panel title="Why it works"><div className={css.text}>{why.map(text => <p key={text}>{sayWhy(text)}</p>)}{ready && <div><Button to={`/builds/${ready.slug}`}>See its build, {ready.name}</Button></div>}</div></Panel>}
        <Panel title="How they link">
          {effects.length ? <dl className={css.links}>{effects.map(effect => (
            <div key={effect}><dt>{sayLinks(effect)}</dt> <dd>{both.filter(l => l.effect === effect).map(l => <p key={l.from.id}><b>{l.from.name}</b> creates it with {l.made.join(', ')}. <b>{l.to.name}</b> pays it off with {l.used.join(', ')}.</p>)}</dd></div>
          ))}</dl> : <p className={css.about}>No direct effect links found. They can still cover for each other, but neither sets the other up.</p>}
        </Panel>
        <Panel title="What to expect">
          <div className={css.text}>
            <p><b>Weapons:</b> {a.weapon === b.weapon ? <>both use the {a.weapon}, so nothing competes for your hand.</> : <>{a.weapon} and {b.weapon}. You swing one at a time, so choose a main.</>}</p>
            <p>{count(a)} and {count(b)} don’t name their weapon.</p>
            <p><b>Covers:</b> {all.join(', ')}.{shared.length > 0 && ` Doubles up on ${andList(shared)}.`}</p>
            <p className={css.about}>Links come from the skill text and haven’t been tested in play. Some effects triggered by skills may not count as your own cast or hit.</p>
          </div>
        </Panel>
      </>}
      <Panel title={`Partners for ${a.name}`}>
        <p className={css.about}>The number counts shared effects and recommended pairs. It shows how much two classes interact, not how strong they are.</p>
        {row(linked)}
        {others.length > 0 && <><h3>No shared effects</h3>{row(others)}</>}
      </Panel>
    </>
  );
}

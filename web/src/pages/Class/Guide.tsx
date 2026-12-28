import {Link} from 'react-router';
import type {ClassCard, ClassTexts} from '../../data/load';
import {andList} from '../../data/ratings';
import {Panel} from '../../ui/Panel';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {useTerms} from '../../ui/useTerms';
import {Pair} from '../Guide/Data';
import css from './Guide.module.css';

const LEVELS = [2, 4, 6, 8, 10];
/** The experience up to a weapon level: 300 for the first, and 100 more for each one after it. */
const experience = (level: number) => 300 * level + 50 * level * (level - 1);

type Props = {card: ClassCard; classes: ClassCard[]; texts: ClassTexts; /** How many skills the class has. */ skills: number; mastery: boolean; onSkill: (name: string) => void};

/** The advice of the guides on one class. */
export function Guide({card, classes, texts, skills, mastery, onSkill}: Props) {
  const own = texts.classes[card.id]!, {build, material} = own, terms = useTerms(), say = {steps: terms(), weapon: terms(), armor: terms(), more: terms(), wants: terms()};
  const free = skills - own.named.length, pairs = texts.pairs.filter(p => p.classes.includes(card.id)), cardOf = (id: string) => classes.find(c => c.id === id)!;
  const most = Math.max(...material?.rows.map(([, value]) => value) ?? []);
  const item = (id: string) => <li key={id}><Link to={`/database/items?${new URLSearchParams({item: id})}`}><Sprite icon={texts.items[id]!.icon} name={texts.items[id]!.name} size={40} />{texts.items[id]!.name}</Link></li>;
  const skill = (name: string) => <button key={name} type="button" onClick={() => onSkill(name)}>{name}</button>;
  const effects = (list: [string, string[]][], none: string) => list.length ? <dl>{list.map(([effect, from]) => <div key={effect}><dt>{say.wants(effect)}</dt> <dd>{from.join(', ')}</dd></div>)}</dl> : <p>{none}</p>;
  return (
    <div className={css.all}>
      <Panel title="Step by step">
        <ol className={css.steps}>{own.steps.map(text => <li key={text}>{say.steps(text)}</li>)}</ol>
        <h3>With its ready build</h3>
        <ol className={css.steps}>{build.steps.map(text => <li key={text}>{say.steps(text)}</li>)}</ol>
        <p className={css.weak}><b>Weak spot</b> {say.steps(build.weak)}</p>
      </Panel>
      <Panel title="Skills to take first">
        <h3>Good first skills</h3>
        <div className={css.skills}>{own.first.map(skill)}</div>
        <h3>In order, for its ready build</h3>
        <ol className={css.order}>{build.order.map(name => <li key={name}>{skill(name)}</li>)}</ol>
        <p className={css.quiet}>Ranks 1 to 5 cost 1, 2, 3, 3 and 3 points. All of these at rank 1 cost <b>{build.points[0]} points</b>, and at rank 5 <b>{build.points[1]} points</b>.{build.between.length > 0 && <> Both totals include rank 1 of the skills in between: {build.between.join(', ')}.</>}</p>
      </Panel>
      <Panel title={card.weapon}>
        <div className={css.text}>
          <p>Craft the <b>{card.weapon}</b> at the Modular Workbench. The best blade or body material is <b>Charged Auric</b>, which also adds a 20 to 40% chance to cast Triple Nimbus Array on hit.</p>
          {own.technique.length ? own.technique.map(([name, text]) => <p key={name}><b>{name}</b> {say.weapon(text)}</p>)
            : <p>The pack files name no special technique for this weapon. It relies on ordinary attacks plus the skills below.</p>}
          {own.named.length ? <p>{own.named.length} of {skills} skills mention this class’s weapon or its technique: {own.named.join(', ')}. The other {num(free)} don’t name it, so they are the likeliest to keep working beside another class’s weapon.</p>
            : <p>None of the {skills} skills mention this class’s weapon or its technique, so they can all work beside another class’s weapon.</p>}
          {mastery && <p>Weapon mastery opens a choice at weapon level {LEVELS.map(level => `${level}\u00a0(${num(experience(level))}\u00a0XP)`).join(', ')}. Levels come from hits and kills with the weapon in hand; target dummies give nothing.</p>}
        </div>
        {material && <>
          <h3>Materials</h3>
          <p className={css.quiet}><b>{material.what}</b> by material. This is the main part alone: handles and other parts add to it.</p>
          <table className={css.materials}><tbody>{material.rows.map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td><span aria-hidden="true"><i style={{width: `${value / most * 100}%`}} /></span></td><td>{value}</td></tr>)}</tbody></table>
        </>}
        {own.otherWeapons.length > 0 && <>
          <h3>Other weapons</h3>
          <p className={css.quiet}>Strong unique weapons that suit the same stats. Abilities that name your class weapon will not trigger with them.</p>
          <ul className={css.items}>{own.otherWeapons.map(item)}</ul>
        </>}
      </Panel>
      <Panel title="Armor">
        <p className={css.text}>{say.armor(own.armor.why)}</p>
        <ul className={css.items}>{own.armor.items.map(item)}</ul>
        <h3>Alternative set</h3>
        <p className={css.text}>{say.armor(own.otherArmor.why)}</p>
        <ul className={css.items}>{own.otherArmor.items.map(item)}</ul>
      </Panel>
      <Panel title="Adding more classes">
        <ol className={css.more}>{own.more.map(({id, power, points, why}) => {
          const other = cardOf(id);
          return <li key={id}><Sprite icon={other.icons[1] ?? null} name={other.name} size={44} bare /><div><Link to={`/classes/${id}`}>{other.name}</Link> <span>Power {power}, {points} points{other.lock && `, ${other.lock.toLowerCase()}`}</span> <p>{say.more(why)}</p></div></li>;
        })}</ol>
        {own.swap.map(({id, why}) => <p key={id} className={css.swap}><b>If you have access:</b> <Link to={`/classes/${id}`}>{cardOf(id).name}</Link> ({cardOf(id).lock.toLowerCase()}). {say.more(why)} Use it instead of the last class above.</p>)}
      </Panel>
      <Panel title="What it creates and what it wants">
        <div className={css.wants}>
          <div><h3>Creates</h3> {effects(own.creates, 'Nothing other classes key off.')}</div>{' '}
          <div><h3>Pays off</h3> {effects(own.uses, 'No skill here needs a particular effect on the enemy, so any partner works.')}</div>
        </div>
        <Link to={`/guides/combos?a=${card.id}`} className={css.link}>See which classes link up with these</Link>
      </Panel>
      {pairs.map(pair => <Panel key={pair.slug} title={`With two classes: ${pair.name}`}><Pair pair={pair} /></Panel>)}
    </div>
  );
}

export function PickIf({texts, id}: {texts: ClassTexts; id: string}) {
  const {pick, about} = texts.classes[id]!;
  return <Panel title="Pick it if"><p>{pick}</p><p className={css.about}>It is about {andList(about)}.</p></Panel>;
}

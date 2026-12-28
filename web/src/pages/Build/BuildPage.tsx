import type {ReactNode} from 'react';
import {Link} from 'react-router';
import type {BuildSheet, ClassCard} from '../../data/load';
import {ClassArt} from '../../ui/ClassArt';
import {Icon} from '../../ui/Icon';
import {Meter} from '../../ui/Meter';
import {num, shareOf} from '../../ui/number';
import {PairArt} from '../../ui/PairArt';
import {Panel} from '../../ui/Panel';
import {Sprite} from '../../ui/Sprite';
import {tint, useAccent} from '../../ui/tint';
import {useTerms} from '../../ui/useTerms';
import {useNarrow} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import {UNKNOWN} from '../Builder/shared';
import css from './Build.module.css';

type Props = {
  /** The line above the name. */
  over: string;
  name: string;
  sheet: BuildSheet;
  classes: ClassCard[];
  /** What the build is about, with a title for phones, where it has a box of its own. */
  about: {title: string; lines: string[]};
  /** A warning, right after the name. */
  note?: ReactNode;
  /** What to know before copying it, before the gear. */
  notes?: ReactNode;
  /** The buttons. */
  children: ReactNode;
};

/** Everything in a build, to read: a ready one, or one that came in a link. */
export function BuildPage({over, name, sheet, classes, about, note, notes, children}: Props) {
  const terms = useTerms(), say = terms(), sayGood = terms(), sayWatch = terms();
  const narrow = useNarrow(), {cost} = sheet, card = (id: string) => classes.find(c => c.id === id);
  useTitle(name);
  const known = sheet.classes.map(card).filter(c => c !== undefined), main = known[0];
  useAccent(main?.color);
  const costs = [[cost.points, cost.points === 1 ? 'class point' : 'class points'], [cost.passives, cost.passives === 1 ? 'passive point' : 'passive points'], [cost.power, 'Power']] as const;
  const costLine = costs.filter(([value]) => value).map(([value, unit]) => `${num(value)}\u00a0${unit}`).join(', ');
  const against = sheet.target === 'Training dummy' ? 'DPS on a training dummy' : `DPS against ${sheet.target}`;
  const price = <>{costLine && <p>Costs {costLine}</p>}{sheet.exploits && <p>Counted with exploits</p>}</>;
  const lines = about.lines.map((line, n) => <p key={n}>{say(line)}</p>);

  const plays = <Panel title="How it plays"><div className={css.ratings}>{sheet.ratings.map(r => <Meter key={r.name} name={r.name} score={r.score} quiet why={r.why} />)}</div></Panel>;
  const damage = (
    <Panel title="Where the damage comes from">
      {sheet.parts.length ? <ul className={css.damage}>{sheet.parts.map((p, n) => (
        <li key={n}><span>{p.name}</span> <b>{shareOf(p.share)}</b><span aria-hidden="true" className={css.bar}><span style={{width: `${Math.max(1, p.share * 100)}%`}} /></span></li>
      ))}</ul> : <p className={css.quiet}>Nothing in this build deals damage that is counted.</p>}
    </Panel>
  );
  return (
    <div className={css.page}>
      <Link to="/builds" className={css.back}><Icon name="back" size={18} />All builds</Link>
      <div className={css.columns}>
        <div className={css.main}>
          <section className={css.hero} aria-label="About">
            {known.length > 1 ? <PairArt ids={sheet.classes} classes={classes} /> : main && <span className={css.one}><ClassArt icons={main.icons} line={false} /></span>}
            <div className={css.inside}>
              <div className={css.head}>
                <div><span>{over}</span><h1 className="wide">{name}</h1></div>
                {narrow && <div className={css.short}><b className="wide">{num(sheet.dps)}</b><span>DPS<span className="sr">{against.slice(3)}</span></span></div>}
              </div>
              {sheet.classes.length > 0 && (
                <div className={css.classes}>{sheet.classes.map((id, n) => {
                  const c = card(id);
                  return c ? <Link key={n} to={`/classes/${id}`}><Sprite icon={c.icons[1] ?? null} name={c.name} size={30} bare />{c.name}</Link> : <span key={n}>{UNKNOWN}</span>;
                })}</div>
              )}
              {narrow ? <div className={css.do}>{sheet.target !== 'Training dummy' && <p>{against}</p>}{price}{children}</div> : lines.length > 0 && <div className={css.about}>{lines}</div>}
            </div>
          </section>
          {note}
          {narrow && lines.length > 0 && <Panel title={about.title}><div className={css.about}>{lines}</div></Panel>}
          {sheet.strengths.length + sheet.weaknesses.length > 0 && <div className={css.pair}>
            {sheet.strengths.length > 0 && <Panel title="Good at"><ul className={css.points}>{sheet.strengths.map(text => <li key={text}><b aria-hidden="true">+</b><span>{sayGood(text)}</span></li>)}</ul></Panel>}
            {sheet.weaknesses.length > 0 && <Panel title="Watch out for"><ul className={`${css.points} ${css.watch}`}>{sheet.weaknesses.map(text => <li key={text}><b aria-hidden="true">!</b><span>{sayWatch(text)}</span></li>)}</ul></Panel>}
          </div>}
          {notes}
          {narrow && <>{plays}{damage}</>}
          <Parts sheet={sheet} classes={classes} />
        </div>
        {!narrow && <aside aria-label="Results" className={css.side}>
          <div className={css.panel}>
            <div><b className={`wide ${css.dps}`}>{num(sheet.dps)}</b><span className={css.quiet}>{against}</span>{price}</div>
            {children}
          </div>
          {damage}
          {plays}
        </aside>}
      </div>
    </div>
  );
}

const capital = (text: string) => text.replace(/^./, c => c.toUpperCase());
/** "Mythic: Ballast Gem, Brawler's Gem" for each rarity. */
function byRarity(list: {name: string; rarity: string}[]): string[] {
  const groups = new Map<string, string[]>();
  for (const {name, rarity} of list) groups.set(rarity, [...groups.get(rarity) ?? [], name]);
  return [...groups].map(([rarity, names]) => `${capital(rarity)}: ${names.join(', ')}`);
}

function Parts({sheet, classes}: {sheet: BuildSheet; classes: ClassCard[]}) {
  return (
    <>
      <Panel title="Gear">
        {sheet.gear.length ? <ul className={css.grid}>{sheet.gear.map((g, n) => (
          <Thing key={n} icon={g.icon} name={g.name} over={g.slot} size={48}
            small={[g.parts.join(', '), ...byRarity([...g.affixes, ...g.gems]), g.enchants.join(', ')].filter(Boolean)} />
        ))}</ul> : <p className={css.quiet}>No gear in this build.</p>}
      </Panel>
      {sheet.skills.length > 0 && <Panel title="Skills"><div className={css.skills}>{sheet.skills.map(({class: id, list, mastery}, n) => {
        const card = classes.find(c => c.id === id);
        return (
          <div key={n} {...tint(card?.color)}>
            <div className={css.whose}><i aria-hidden="true" /><h3>{card?.name ?? UNKNOWN}</h3><span>{!card ? 'This site leaves this class out' : list.length ? `${list.length} skill${list.length === 1 ? '' : 's'}` : 'No skills'}</span></div>
            {list.length > 0 && <ul>{list.map(s => <li key={s.name}><Sprite icon={s.icon} name={s.name} size={48} /><b>{s.name}</b> <span>Rank {s.rank}</span>{s.picks.length > 0 && <> <span>{s.picks.join(', ')}</span></>}</li>)}</ul>}
            {mastery.length > 0 && <p>Weapon mastery: {mastery.join(', ')}</p>}
          </div>
        );
      })}</div></Panel>}
      {sheet.spells.length > 0 && <Panel title="Spells"><ul className={css.grid}>{sheet.spells.map((s, n) => <Thing key={n} icon={s.icon} name={s.name} under={`Level ${s.level}`} />)}</ul></Panel>}
      {sheet.passives.length + sheet.small.length > 0 && <Panel title="Passives">
        <ul className={css.list}>{sheet.passives.map((p, n) => <Thing key={n} icon={p.icon} name={p.name} under={[p.text, p.choice && `Picked: ${p.choice}.`].filter(Boolean).join(' ')} />)}</ul>
        {sheet.small.length > 0 && <p className={css.nodes}>Small nodes: {sheet.small.join(', ')}</p>}
      </Panel>}
      {sheet.elixirs.length > 0 && <Panel title="Elixirs"><ul className={css.grid}>{sheet.elixirs.map(e => <Thing key={e.name} icon={e.icon} name={e.name} />)}</ul></Panel>}
      {sheet.pets && <Panel title="Pets"><p>{sheet.pets.join(', ')}</p></Panel>}
      {sheet.extra && <Panel title="Extra stats"><p className={css.quiet}>Added by hand, such as buffs from food or friends.</p><p>{sheet.extra.join(', ')}</p></Panel>}
    </>
  );
}

function Thing({icon, name, over, under, small = [], size = 44}: {icon: number | null; name: string; over?: string; under?: string; small?: string[]; size?: number}) {
  return (
    <li><Sprite icon={icon} name={name} size={size} /><div>{over && <small>{over}</small>} <b>{name}</b> {under && <span>{under}</span>}{small.map(line => <small key={line}>{line}</small>)}</div></li>
  );
}

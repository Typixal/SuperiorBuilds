import {useRef} from 'react';
import {Link, useParams, useSearchParams} from 'react-router';
import type {ClassCard, ClassNumbers} from '../../data/load';
import {classLine} from '../../data/names';
import {andList, fightsWith, nth, rangeOf, standing, wordOf} from '../../data/ratings';
import {lists, useList} from '../../data/useList';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {ClassArt} from '../../ui/ClassArt';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Icon} from '../../ui/Icon';
import {Meter} from '../../ui/Meter';
import {num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {Segmented} from '../../ui/Segmented';
import {SkillPath} from '../../ui/SkillPath';
import {Sprite} from '../../ui/Sprite';
import {useAccent} from '../../ui/tint';
import {useNarrow} from '../../ui/useNarrow';
import {useTerms} from '../../ui/useTerms';
import {useTitle} from '../../ui/useTitle';
import {Bare} from '../Build';
import {follows, isPath} from '../Builder/skills';
import {starterBuild} from '../Start/starter';
import {AllSkills} from './AllSkills';
import css from './Class.module.css';
import {Guide, PickIf} from './Guide';
import {SkillBox} from './SkillBox';

type Numbers = ClassNumbers['classes'][string];

/** One class: how it plays, how good it is, and every skill. */
export function Class() {
  const {id} = useParams(), {list: classes, error, retry} = useList(lists.classes), {list: numbers, error: noNumbers, retry: again} = useList(lists.numbers);
  if (error || noNumbers) return <Bare title="Class"><Failed error={(error || noNumbers)!} retry={() => { if (error) retry(); if (noNumbers) again(); }} /></Bare>;
  if (!classes || !numbers) return <Bare title="Class"><p role="status" className={css.quiet}>Loading the class</p></Bare>;
  const card = classes.find(c => c.id === id), own = card && numbers.classes[card.id];
  if (!own) return <Bare title="Class not found"><Empty text="There is no class at this address."><Button to="/classes">See all classes</Button></Empty></Bare>;
  return <ClassPage key={card.id} card={card} own={own} average={numbers.average} classes={classes} />;
}

function ClassPage({card, own, average, classes}: {card: ClassCard; own: Numbers; average: number[]; classes: ClassCard[]}) {
  useTitle(card.name);
  useAccent(card.color);
  const {advanced, setAdvanced} = usePrefs(), narrow = useNarrow(), [params, setParams] = useSearchParams(), box = useRef<HTMLElement>(null);
  const {open} = useBuild(), {busy, error, run} = useOpen();
  const skills = Object.entries(own.skills).map(([name, skill]) => ({name, ...skill})), chosen = skills.find(s => s.name === params.get('skill')) ?? skills[0]!;
  const pick = (name: string) => setParams({skill: name}, {replace: true, preventScrollReset: true});
  const {list: texts, error: noTexts, retry: textsAgain} = useList(lists.texts), terms = useTerms(), sayPlays = terms(), sayMastery = terms();
  const show = (name: string) => { pick(name); box.current?.scrollIntoView({block: 'nearest'}); };
  const mode = <Segmented label="How much detail" value={advanced ? 'advanced' : 'simple'} onChange={value => setAdvanced(value === 'advanced')} options={[{value: 'simple', name: 'Simple'}, {value: 'advanced', name: 'Advanced'}]} />;

  const good = <HowGood card={card} own={own} average={average} classes={classes.length} advanced={advanced} />;
  const plays = (
    <Panel title="How it plays">
      <p className={css.how}>{sayPlays(card.starter.why)}</p>
      <div className={css.points}>
        <div><h3>Good at</h3> <ul>{card.strengths.map(text => <li key={text}><b aria-hidden="true">+</b><span>{sayPlays(text)}</span></li>)}</ul></div>{' '}
        <div><h3>Watch out for</h3> <ul className={css.watch}>{card.watchOut.map(text => <li key={text}><b aria-hidden="true">!</b><span>{sayPlays(text)}</span></li>)}</ul></div>
      </div>
    </Panel>
  );
  const path = (
    <Panel title="Skills" aside={!narrow && (isPath(skills) ? 'Each one unlocks the next' : 'Most skills need another one first')}>
      <div className={css.path}><SkillPath size={64} selected={chosen.name} onPick={pick} skills={skills.map((s, n) => ({name: s.name, icon: s.icon, note: s.kind, linked: follows(skills, n)}))} /></div>
      <SkillBox ref={box} skill={chosen} advanced={advanced} narrow={narrow} />
    </Panel>
  );
  const mastery = own.mastery.length > 0 && (
    <Panel title="Weapon mastery" aside={!narrow && 'Pick one of each pair'}>
      <ol className={css.mastery}>{own.mastery.map((pair, n) => <li key={n}><span aria-hidden="true">{n + 1}</span><div>{pair.map(m => <p key={m.name}><b>{m.name}</b> <span>{sayMastery(m.text)}</span></p>)}</div></li>)}</ol>
    </Panel>
  );
  const all = advanced && <AllSkills skills={skills} chosen={chosen.name} onPick={show} />;
  const {ready} = own, build = (
    <Panel title="Ready build">
      <Link to={`/builds/${card.build}`} className={css.ready}><span><b>{ready.name}</b> <b>{num(ready.dps)}</b> <span>DPS</span></span> <span>{classLine(ready.classes, classes)}, {num(ready.points)} class points</span></Link>
      <Link to={`/builds?class=${card.id}`} className={css.more}>See all builds</Link>
    </Panel>
  );
  const pairs = own.pairs.length > 0 && (
    <Panel title="Pairs well with">
      <ul className={css.pairs}>{own.pairs.map(([id, why]) => {
        const other = classes.find(c => c.id === id);
        return other && <li key={id}><Link to={`/classes/${id}`}><Sprite icon={other.icons[1] ?? null} name={other.name} size={44} bare /><span><b>{other.name}</b> <span>{why}</span></span></Link></li>;
      })}</ul>
    </Panel>
  );
  const style = <><Panel title="Playstyle"><p>{card.tags.join(', ')}</p></Panel>{texts && <PickIf texts={texts} id={card.id} />}</>;
  const guide = texts ? <Guide card={card} classes={classes} texts={texts} skills={skills.length} mastery={own.mastery.length > 0} onSkill={show} /> : noTexts && <Failed error={noTexts} retry={textsAgain} />;

  return (
    <div className={css.page}>
      <div className={css.hero}>
        <div className={css.top}><Link to="/classes" className={css.back}><Icon name="back" size={18} />All classes</Link>{!narrow && mode}</div>
        <section aria-label="About" className={css.about}>
          <div className={css.art}><ClassArt icons={card.icons} line={false} /></div>
          <div className={css.words}>
            <h1 className="wide">{card.name}</h1>
            <p className={css.role}>{card.role}, {card.weapon}</p>
            {card.lock && <span className={css.lock}>{card.lock}</span>}
            <p className={css.pitch}>{card.pitch}</p>
            {error && <p role="alert" className={css.error}>{error}</p>}
            <div className={css.acts}>
              <Button kind="main" disabled={busy} onClick={() => void run(() => starterBuild(card), open, '/build/class')}>Start as {card.name}</Button>
              <Button to={`/builds/${card.build}`}>See its build</Button>
            </div>
          </div>
        </section>
      </div>
      {narrow ? <div className={css.one}>{mode}{good}{plays}{path}{pairs}{mastery}{build}{style}{guide}{all}</div>
        : <div className={css.columns}><div>{plays}{path}{mastery}{guide}{all}</div><aside aria-label="Goes with">{good}{build}{pairs}{style}</aside></div>}
    </div>
  );
}

function HowGood({card, own, average, classes, advanced}: {card: ClassCard; own: Numbers; average: number[]; classes: number; advanced: boolean}) {
  const {best, lacks} = standing(own.ratings, card.tags), total = Object.keys(own.skills).length, {counted} = own;
  return (
    <Panel title="How good is it">
      <p className={css.dps}><b className="wide">{num(own.dps)}</b> <span>DPS on its own</span></p>
      <p className={css.place}><b>{nth(own.place)} of {classes} classes.</b> {counted ? `${counted} of its ${total} skills change${counted === 1 ? 's' : ''} this number. Summons, healing and many other effects aren’t counted.`
        : `None of its ${total} skills change this number, so read it as the weapon alone. Summons and many other effects aren’t counted.`}</p>
      {best.length > 0 && <p className={css.best}><b>Best at</b> {andList(best)}</p>}
      {lacks.length > 0 && <p className={css.lacks}><b>Little or no</b> {andList(lacks)}</p>}
      <div className={css.ratings}>
        {own.ratings.map((r, n) => r.name === 'Range' ? <div key={r.name} className={css.range}><p><b>Range</b> <span>{rangeOf(card.tags)}</span></p> <p>{fightsWith(card.weapon)}</p></div>
          : <Meter key={r.name} name={r.name} score={r.score} word={wordOf(r.score)} why={r.why} {...(advanced && {average: average[n], note: `${r.score} of 5, average ${average[n]}`})} />)}
      </div>
      {advanced && <p className={css.legend}>The line on each bar is the average of all {classes} classes. Rated in its ready build’s gear, from the pack’s files, not tested in game.</p>}
    </Panel>
  );
}

import {Fragment, useEffect, useState} from 'react';
import {Link, useLocation} from 'react-router';
import {choose, setMastery, setRank} from '../../engine/logic.js';
import type {Class, ClassPick, Skill} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {useWhatIf} from '../../state/useWhatIf';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {Gain} from '../../ui/Gain';
import {Panel} from '../../ui/Panel';
import {Segmented} from '../../ui/Segmented';
import {SkillPath} from '../../ui/SkillPath';
import {Sprite} from '../../ui/Sprite';
import {useTerms} from '../../ui/useTerms';
import {UNKNOWN, useFrame} from './shared';
import {Late, Layout} from './Layout';
import {follows, isPath, rankLines, skillText} from './skills';
import css from './SkillsStep.module.css';

const RANKS = [1, 2, 3, 4, 5];
const GO = {back: {to: '/build/class', name: 'Back'}, next: {to: '/build/gear', name: 'gear'}};
type Edit = (change: (pick: ClassPick) => void) => void;

export function SkillsStep() {
  const {change} = useBuild(), {build, catalog, at, look} = useFrame(), {state} = useLocation(), [wanted, setWanted] = useState<string>(state?.skill ?? '');
  // The database leads to one skill, also one of another class of the build.
  useEffect(() => {
    const n = build.classes.findIndex(c => c.id === state?.class);
    if (n >= 0) look(n);
  }, [state]);
  const pick = build.classes[at];
  if (!pick) return <Layout {...GO} main={<Panel><Empty text="This build has no class yet, so there are no skills to learn."><Button to="/build/class">Pick a class</Button></Empty></Panel>} />;
  if (!catalog) return <Layout {...GO} main={<Panel><p role="status" className={css.quiet}>Loading the skills</p></Panel>} />;

  const kind = (id: string) => catalog.classes.find(c => c.id === id), known = kind(pick.id), skill = known?.skills.find(s => s.name === wanted) ?? known?.skills[0];
  const edit: Edit = to => change(b => to(b.classes[at]!));
  const tabs = build.classes.map((c, n) => {
    const of = kind(c.id);
    return {value: String(n), name: of?.name ?? UNKNOWN, ...(of && {note: `${of.skills.filter(s => c.skills[s.name]).length} of ${of.skills.length}`})};
  });
  return (
    <Layout {...GO}
      main={<>
        <div className={css.box}>
          <div className={css.tabs}>
            <Segmented many label="Class" options={tabs} value={String(at)} onChange={n => look(Number(n))} />
            {known && <span className={css.quiet}>{isPath(known.skills) ? 'Each skill unlocks the next one.' : 'Most skills need another one first.'}</span>}
          </div>
          {known && skill ? <>
            <SkillPath size={68} selected={skill.name} onPick={setWanted} skills={known.skills.map((s, n) => {
              const rank = pick.skills[s.name] ?? 0;
              return {name: s.name, icon: s.icon, note: rank ? `Rank ${rank}` : 'Not learned', linked: follows(known.skills, n), learned: rank > 0};
            })} />
            <div className={css.every}>
              <Button onClick={() => edit(c => { for (const s of known.skills) c.skills[s.name] = 5; })}>All to rank 5</Button>
              <Button onClick={() => edit(c => { c.skills = {}; c.picks = []; })}>Clear skills</Button>
            </div>
          </> : <Empty text="This site leaves this class out, so its skills do not show here."><Link to="/build/class">Remove it in the first step</Link></Empty>}
        </div>
        {known && skill && <Late><RanksPanel skill={skill} rank={pick.skills[skill.name] ?? 0} picks={pick.picks} /></Late>}
        {known && known.mastery.length > 0 && <Late><MasteryPanel known={known} pick={pick} edit={edit} /></Late>}
      </>}
      side={known && skill && <SkillPanel key={`${at} ${skill.name}`} skill={skill} pick={pick} at={at} edit={edit} />} />
  );
}

/** What the skill does, its rank, and what one chooses inside it. */
function SkillPanel({skill, pick, at, edit}: {skill: Skill; pick: ClassPick; at: number; edit: Edit}) {
  const say = useTerms()(), {build} = useFrame(), {advanced} = usePrefs(), rank = pick.skills[skill.name] ?? 0;
  const answers = useWhatIf(build, 'ranks', Object.fromEntries([0, ...RANKS].map(r => [r, b => {
    const {skills} = b.classes[at] ?? {skills: {}};
    if (r) skills[skill.name] = r;
    else delete skills[skill.name];
  }])));
  const without = answers[0], gain = (r: number) => without && answers[r] ? answers[r].report.dps - without.report.dps : null, points = (r: number) => answers[r]?.cost.skills ?? 0;
  const counted = RANKS.some(r => Math.abs(gain(r) ?? 0) >= 0.5), all = RANKS.every(r => gain(r) !== null), needs = skill.requires && !pick.skills[skill.requires];
  return (
    <section className={css.skill}>
      <div className={css.title}><Sprite icon={skill.icon} name={skill.name} size={76} /><div><span className={css.quiet}>{skill.kind}</span><h3 className="wide">{skill.name}</h3></div></div>
      <div className={css.words}>{skillText(skill.text).map((part, n) => Array.isArray(part) ? <ul key={n}>{part.map(point => <li key={point}>{say(point)}</li>)}</ul> : <p key={n}>{say(part)}</p>)}</div>
      <div role="group" aria-label="Rank" className={css.ranks}>
        {RANKS.map(r => (
          <button key={r} type="button" aria-pressed={r <= rank} aria-label={`${skill.name} rank ${r}`} onClick={() => edit(c => setRank(c, skill, r))}>{r}</button>
        ))}
        {advanced && counted && RANKS.map(r => <span key={r}><Gain value={gain(r) ?? NaN} /></span>)}
      </div>
      {all && (
        <p className={css.points}>
          {rank < 5 ? `Rank ${rank + 1} costs ${points(rank + 1) - points(rank)} class point${points(rank + 1) - points(rank) === 1 ? '' : 's'}.` : `All five ranks cost ${points(5) - points(0)} class points. Press 5 again to take one off.`}
        </p>
      )}
      {needs && <p className={css.needs}>Needs {skill.requires} first.</p>}
      {all && (counted ? <p className={css.adds}>{rank ? <>This skill adds <Gain value={gain(rank)!} unit /> to your build.</> : <>At rank 5 it changes your build by <Gain value={gain(5)!} unit />.</>}{advanced && ' The numbers below the ranks compare with not having it.'}</p>
        : <p className={css.adds}><b>Not in the DPS number.</b> This skill helps in ways a training dummy can not show.</p>)}
      {skill.options.map(([from, names]) => (
        <div key={from} className={css.choice}>
          <h4 id={`from${from}`}>{from > rank ? `Pick one, from rank ${from}` : 'Pick one'}</h4>
          <div role="group" aria-label={`Pick one, from rank ${from}`}>
            {names.map(name => {
              const text = (skill.perks.find(p => p.name === name && p.rank === from) ?? skill.perks.find(p => p.name === name))?.text.split('\n')[0];
              return <button key={name} type="button" disabled={from > rank} aria-pressed={pick.picks.includes(`${skill.name}|${name}`)} onClick={() => edit(c => choose(c, skill, from, name))}><b>{name}</b>{text && <> <span>{text}</span></>}</button>;
            })}
          </div>
        </div>
      ))}
    </section>
  );
}

/** What changes from rank to rank, and the extras that a rank unlocks. */
function RanksPanel({skill, rank, picks}: {skill: Skill; rank: number; picks: string[]}) {
  const own = skill.ranks.flatMap(rankLines), extras = skill.perks.filter(p => !p.choice);
  const choices = skill.choices.map(text => ({name: text.split(':')[0]!, lines: rankLines(text)})).filter(c => c.lines.length);
  const lines = (list: typeof own, on = true) => <ol className={css.lines}>{list.map(l => <li key={l.rank} className={on && l.rank <= rank ? undefined : css.quiet}><b>{l.rank}</b><span>{l.text}</span></li>)}</ol>;
  if (!own.length && !choices.length && !extras.length) return null;
  return (
    <section aria-label="Ranks" className={css.grows}>
      {(own.length > 0 || choices.length > 0) && (
        <div>
          <h3>What each rank adds to {skill.name}</h3>
          {own.length > 0 && lines(own)}
          {choices.map(c => <Fragment key={c.name}><h4>{c.name}</h4>{lines(c.lines, picks.includes(`${skill.name}|${c.name}`))}</Fragment>)}
        </div>
      )}
      {extras.length > 0 && (
        <ul className={css.extras}>
          {extras.map(p => {
            const [text, ...more] = p.text.split('\n'), on = p.rank <= rank;
            return (
              <li key={p.name} className={on ? undefined : css.quiet}>
                <p><b>{p.name}</b><span>{on ? 'Active' : `At rank ${p.rank}`}</span></p>{text}
                {more.flatMap(rankLines).map(l => <span key={l.rank} className={l.rank <= rank ? css.grown : `${css.grown} ${css.quiet}`}>Rank {l.rank}: {l.text}</span>)}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function MasteryPanel({known, pick, edit}: {known: Class; pick: ClassPick; edit: Edit}) {
  return (
    <Panel title="Weapon mastery" aside="Pick one of each pair">
      <ol className={css.mastery}>
        {known.mastery.map((tier, t) => (
          <li key={t}>
            <span aria-hidden="true">{t + 1}</span>
            {tier.map((m, n) => <button key={m.name} type="button" aria-pressed={pick.mastery[t] === n + 1} onClick={() => edit(c => setMastery(c, t, n + 1))}><b>{m.name}</b> <span>{m.text}</span></button>)}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

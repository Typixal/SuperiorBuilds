import type {Ref} from 'react';
import type {SkillNumbers} from '../../data/load';
import {growth, lossOf} from '../../data/ratings';
import {Gain} from '../../ui/Gain';
import {Sprite} from '../../ui/Sprite';
import {useTerms} from '../../ui/useTerms';
import css from './SkillBox.module.css';

const RANKS = [1, 2, 3, 4, 5];
const either = (list: string[]) => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} or ${list.at(-1)}`;

type Props = {ref: Ref<HTMLElement>; skill: SkillNumbers & {name: string}; /** All five ranks, in place of the first and the last. */ advanced: boolean; narrow: boolean};

/** Everything about one skill. */
export function SkillBox({ref, skill, advanced, narrow}: Props) {
  const say = useTerms()(), {gains, values, notes, extras} = skill, grown = values.map(v => ({...v, grown: growth(v.ranks)}));
  const loss = lossOf(gains), shown = advanced ? grown : grown.filter(v => v.grown);
  return (
    <article ref={ref} className={css.box}>
      <div aria-live="polite" className={css.head}>
        <Sprite icon={skill.icon} name={skill.name} size={60} />
        <div className={css.name}><h3 className="wide">{skill.name}</h3> <span>{skill.kind}. {skill.requires ? `Needs ${skill.requires}` : 'First in the path'}.</span></div>{' '}
        <div className={css.gain}>{loss ? <><Gain value={loss.worst} unit /> <span>{loss.ranks}, no change at rank 5</span></> : gains ? <><Gain value={gains[4]!} unit /> <span>in its ready build</span></> : <><b>No DPS counted</b> <span>It helps in ways the DPS number leaves out</span></>}</div>
      </div>
      {skill.text && <p className={css.text}>{say(skill.text)}</p>}
      {skill.bullets.length > 0 && <ul className={css.bullets}>{skill.bullets.map(text => <li key={text}>{say(text.replace(/^▸\s*/, ''))}</li>)}</ul>}
      {skill.choices.length + skill.choiceTexts.length > 0 && <div className={css.choices}>
        {skill.choices.map(c => <p key={c.rank}>At rank {c.rank}, pick {either(c.options)}.</p>)}
        {skill.choiceTexts.map(text => <p key={text}>{say(text)}</p>)}
      </div>}
      {shown.length + notes.length + (advanced && gains ? 1 : 0) > 0 && <>
        <h4>How it grows, rank 1 to 5</h4>
        {advanced ? <Ranks values={shown} gains={gains} narrow={narrow} /> : shown.map(({label, grown}) => (
          <div key={label} className={css.row}>
            <span>{label}</span>{' '}
            <span className={grown && 'to' in grown ? css.whole : undefined}>{grown && ('list' in grown ? <b>{grown.list}</b> : <><i>{grown.from || 'up to'}</i> {grown.from && <><i role="img" aria-label="to">→</i> </>}<b>{grown.to}</b></>)}</span>
          </div>
        ))}
        {notes.map(text => <p key={text} className={css.row}>{text}.</p>)}
      </>}
      {extras.length > 0 && <>
        <h4>Extra effects</h4>
        <ul className={css.extras}>{extras.map((x, n) => (
          <li key={n}><span>Rank {x.rank}</span> <div><b>{x.name}</b> <p>{say(x.text)}</p>{advanced && x.more.length > 0 && <p className={css.later}>{x.more.join('. ')}.</p>}</div></li>
        ))}</ul>
      </>}
    </article>
  );
}

type Value = SkillNumbers['values'][number] & {grown: ReturnType<typeof growth>};

/** Whether every rank adds something else, which needs words and not columns. */
const isList = ({grown}: Value) => grown !== null && 'list' in grown;

/** A column for every rank. On phones the name of a value stands above its row. */
function Ranks({values, gains, narrow}: {values: Value[]; gains: number[] | null; narrow: boolean}) {
  return (
    <table className={narrow ? `${css.ranks} ${css.stacked}` : css.ranks}>
      {(gains || values.some(v => !isList(v))) && <thead><tr><th scope="col">Rank</th>{RANKS.map(r => <th key={r} scope="col">{r}</th>)}</tr></thead>}
      <tbody>
        {values.map(value => {
          const {label, ranks} = value;
          return isList(value) ? <tr key={label}><td colSpan={6} className={css.list}>{label}. {ranks.flatMap((added, n) => added ? `Rank ${n + 1}: ${added}.` : []).join(' ')}</td></tr>
            : <tr key={label}><th scope="row">{label}</th>{ranks.map((one, n) => <td key={n}>{one || '–'}</td>)}</tr>;
        })}
        {gains && <tr><th scope="row">DPS added in its ready build</th>{gains.map((gain, n) => <td key={n}><Gain value={gain} /></td>)}</tr>}
      </tbody>
    </table>
  );
}

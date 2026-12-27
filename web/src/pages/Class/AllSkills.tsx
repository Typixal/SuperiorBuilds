import type {SkillNumbers} from '../../data/load';
import {steps} from '../../data/ratings';
import {Gain} from '../../ui/Gain';
import {Panel} from '../../ui/Panel';
import {Sprite} from '../../ui/Sprite';
import css from './AllSkills.module.css';

type Props = {skills: (SkillNumbers & {name: string})[]; chosen: string; onPick: (name: string) => void};

/** Every skill in one or a few lines. Pressing one opens it in the box above. */
export function AllSkills({skills, chosen, onPick}: Props) {
  return (
    <Panel title="All skills in numbers">
      <div className={css.rows}>{skills.map(s => {
        const lines = steps(s), {length} = s.extras;
        return (
          <button key={s.name} type="button" aria-pressed={s.name === chosen} onClick={() => onPick(s.name)}>
            <Sprite icon={s.icon} name={s.name} size={44} />
            <span className={css.name}><b>{s.name}</b> <span>{s.kind}</span></span>{' '}
            <span className={css.values}>{lines.map(line => <span key={line}>{line} </span>)}{!lines.length && <i>{length ? `Grows through ${length} extra effect${length > 1 ? 's' : ''}` : 'Same at every rank'}</i>}</span>{' '}
            <span className={css.gain}>{s.gains ? <Gain value={s.gains[4]!} /> : <i>–</i>}<span className="sr">{s.gains ? ' DPS' : 'No DPS counted'}</span></span>
          </button>
        );
      })}</div>
      <p className={css.note}>Rank 1 to rank 5. The last number is the DPS lost if you take the skill out of the ready build. Skills share credit, so they don’t add up. A dash means no DPS is counted.</p>
    </Panel>
  );
}

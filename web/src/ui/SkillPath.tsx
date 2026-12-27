import type {CSSProperties} from 'react';
import css from './SkillPath.module.css';
import {Sprite} from './Sprite';

type Step = {name: string; icon: number | null; /** Below the name. */ note: string; /** Whether it needs the one before it. */ linked: boolean; /** Left out where no build says so. */ learned?: boolean};
type Props = {skills: Step[]; selected: string; onPick: (name: string) => void; /** The width of a picture. */ size: number};

/** The skills of a class in the order they unlock, seven in a row. On phones one row that scrolls sideways. */
export function SkillPath({skills, selected, onPick, size}: Props) {
  return (
    <div className={css.frame}>
      <div role="group" aria-label="Skills" className={css.path} style={{'--size': `${size}px`} as CSSProperties}>
        {skills.map(s => (
          <button key={s.name} type="button" className={s.linked ? css.linked : undefined} aria-pressed={s.name === selected} data-learned={s.learned} onClick={() => onPick(s.name)}>
            <span className={css.pic}><Sprite icon={s.icon} name={s.name} size={size} /></span>
            <b>{s.name}</b> <span className={css.note}>{s.note}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

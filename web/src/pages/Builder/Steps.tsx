import {Link} from 'react-router';
import type {Build} from '../../engine/types';
import {Icon} from '../../ui/Icon';
import css from './Steps.module.css';

type Step = {id: string; name: string; text: string; /** What the build has of it. */ count?: (build: Build) => string};

const gear = (b: Build) => [b.weapon, b.offhand, ...b.armor, ...b.curios.map(c => c.gear)].filter(g => g.item || g.parts).length;
export const STEPS: Step[] = [
  {id: 'class', name: 'Class', text: 'Your main class sets the weapon. A second class adds more skills.', count: b => `${b.classes.length} picked`},
  {id: 'skills', name: 'Skills', text: 'Pick a skill to read it, then set its rank.', count: b => `${b.classes.reduce((sum, c) => sum + Object.values(c.skills).filter(Boolean).length, 0)} learned`},
  {id: 'gear', name: 'Gear', text: 'Pick a slot, then try a swap. Damage updates as you go.', count: b => `${gear(b)} equipped`},
  {id: 'spells', name: 'Spells', text: 'What you cast alongside your weapon.', count: b => `${b.spells.length} added`},
  {id: 'passives', name: 'Passives', text: 'Big bonuses you buy with passive points.', count: b => `${b.passives.length} taken`},
  {id: 'review', name: 'Review', text: 'Check it, fix it, then share it.'},
];

/** All six steps. Any of them can be opened at any time. */
export function Steps({build, at, folded = false, onPick}: {build: Build; at: number; /** Narrow, with each name below its number. */ folded?: boolean; onPick?: () => void}) {
  return (
    <nav aria-label="Build steps">
      <ol className={folded ? css.folded : css.steps}>
        {STEPS.map((step, n) => (
          <li key={step.id}>
            <Link to={`/build/${step.id}`} aria-current={n === at ? 'step' : undefined} onClick={onPick}>
              <span className={n < at ? css.done : css.number}>{n < at ? <Icon name="check" size={16} /> : n + 1}</span>
              <b>{step.name}</b>{!folded && n !== at && step.count && <span className={css.count}>{step.count(build)}</span>}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

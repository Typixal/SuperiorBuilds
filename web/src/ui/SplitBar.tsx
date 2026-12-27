import {percent} from './number';
import css from './SplitBar.module.css';

const NAMED = 3;

/** One bar for what does the damage: the three largest parts, then the rest. Shares go from 0 to 1. */
export function SplitBar({parts}: {parts: {name: string; share: number}[]}) {
  const sorted = parts.filter(p => p.share >= 0.0005).sort((a, b) => b.share - a.share), rest = sorted.slice(NAMED).reduce((sum, p) => sum + p.share, 0);
  const shown = [...sorted.slice(0, NAMED), ...(rest ? [{name: 'the rest', share: rest}] : [])];
  return (
    <div role="img" aria-label={shown.map(p => `${p.name} ${percent(p.share)}`).join(', ') || 'No damage'} className={css.bar}>
      {shown.map((p, n) => <span key={n} style={{flexGrow: p.share}} />)}
    </div>
  );
}

import type {Evaluation} from '../../engine/types';
import {percent} from '../../ui/number';
import {Improve} from './Improve';
import css from './ResultBar.module.css';

const SHOWN = 4;

/** The results in full: what does the damage, and what the pack would not allow. */
export function ResultsPanel({result, life}: {result: Evaluation; life: string[][]}) {
  const parts = result.report.parts.toSorted((a, b) => b.share - a.share);
  const rest = parts.slice(SHOWN);
  if (rest.length > 1) parts.splice(SHOWN, rest.length, {name: `${rest.length} more`, share: rest.reduce((sum, p) => sum + p.share, 0), dps: 0, detail: ''});
  return (
    <div className={css.panel}>
      <section>
        <h3>Where the damage comes from</h3>
        {parts.length ? <ul className={css.parts}>{parts.map((p, n) => <li key={n}><span>{p.name}</span><i><i style={{width: percent(p.share)}} /></i><b>{percent(p.share)}</b></li>)}</ul> : <p>Nothing in this build deals damage yet.</p>}
      </section>
      <div className={`${css.life} ${css.brief}`}>{life.map(([value, name]) => <span key={name}><b>{value}</b> {name}</span>)}</div>
      <section>
        <h3>What to improve next</h3>
        <Improve />
      </section>
      <section>
        <h3>Fix these</h3>
        {result.warnings.length ? <ul className={css.fixes}>{result.warnings.map((w, n) => <li key={n}><b>{w.place}.</b> {w.text}</li>)}</ul> : <p>The pack allows all of this.</p>}
      </section>
    </div>
  );
}

import {useEffect, useState} from 'react';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {CountUp} from '../../ui/CountUp';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {num, percent} from '../../ui/number';
import {SplitBar} from '../../ui/SplitBar';
import css from './ResultBar.module.css';
import {ResultsPanel} from './ResultsPanel';

/** The damage of the open build at the bottom of the Builder. In Advanced it starts opened up, except on phones, where that would cover the step. */
export function ResultBar() {
  const {result, trial, working, error, canUndo, undo, drop, retry} = useBuild(), {advanced} = usePrefs();
  const [chosen, setChosen] = useState<boolean | null>(null), open = chosen ?? (advanced && matchMedia('(min-width: 1000px)').matches);
  useEffect(() => setChosen(null), [advanced]);

  const report = result?.report, parts = report?.parts.toSorted((a, b) => b.share - a.share) ?? [], lead = parts[0], before = trial ? result?.before : null;
  // The engine writes "32.5 health, 13 armor, 33% dodge" for how tough the build is.
  const life = result?.analysis.ratings.find(r => r.name === 'Toughness')?.why.split(', ').map(text => text.split(' ')) ?? [], fix = result?.warnings.length ?? 0;
  const state = error ? css.old : working ? css.late : undefined;
  return (
    <section aria-label="Results" className={css.results}>
      {open && result && <ResultsPanel result={result} life={life} />}
      {error && (
        <div role="alert" className={css.error}>
          <p>{error}</p>
          {canUndo ? <button type="button" onClick={undo}>Undo the last change</button> : <button type="button" onClick={retry}>Try again</button>}
        </div>
      )}
      <div className={css.bar}>
        <div className={css.dps}>
          <span data-testid="dps" className={`wide ${state ?? ''}`} aria-hidden="true">{report ? <CountUp value={report.dps} /> : '?'}</span>
          <b aria-hidden="true">DPS{before != null && <span className={css.short}><Gain value={report!.dps - before} /></span>}</b>
          <span role="status" className="sr">{report && !working && !error && `${num(report.dps)} DPS`}</span>
        </div>
        {trial && (
          <div className={css.trial}>
            <span>{before != null && !error && <Gain value={report!.dps - before} />} with {trial.label}{before != null && <small>Was {num(before)}</small>}</span>
            <button type="button" onClick={drop}>Undo</button>
          </div>
        )}
        {lead && <div className={`${css.split} ${state ?? ''}`}><p><b>{lead.name}</b><span>{percent(lead.share)} of damage</span></p><SplitBar parts={parts} /></div>}
        <div className={`${css.life} ${state ?? ''}`}>{life.map(([value, name]) => <span key={name}><b>{value}</b> {name}</span>)}</div>
        <div className={css.end}>
          {fix > 0 && <button type="button" className={css.fix} aria-expanded={open} onClick={() => setChosen(true)}><Icon name="warning" size={18} />{fix} to fix</button>}
          <button type="button" className={css.more} aria-expanded={open} onClick={() => setChosen(!open)}>
            <span className={css.long}>{open ? 'Shrink to bar' : 'Full results'}</span><span className={css.brief}>{open ? 'Hide' : 'Results'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}

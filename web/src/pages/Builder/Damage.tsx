import {useBuild} from '../../state/build';
import {CountUp} from '../../ui/CountUp';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import css from './Damage.module.css';

/** Dims a number that is not for the build as it is now. */
export function useDim() {
  const {working, error} = useBuild();
  return error ? css.old : working ? css.late : undefined;
}

/** The large number, in the bar and in the panel. */
export function Damage() {
  const {result, trial, working, error} = useBuild(), dps = result?.report.dps, before = trial ? result?.before : null;
  return (
    <div className={css.dps}>
      <span data-testid="dps" className={`wide ${useDim() ?? ''}`} aria-hidden="true">{dps === undefined ? '?' : <CountUp value={dps} />}</span>
      <b aria-hidden="true">DPS{before != null && <span className={css.short}><Gain value={dps! - before} /></span>}</b>
      <span role="status" className="sr">{dps !== undefined && !working && !error && `${num(dps)} DPS`}</span>
    </div>
  );
}

/** What is on trial, and the way to drop it. */
export function TrialLine() {
  const {result, trial, error, drop} = useBuild(), before = result?.before;
  return trial && (
    <div data-trial="" className={css.trial}>
      <span>{before != null && !error && <Gain value={result!.report.dps - before} />} with {trial.label}{before != null && <small>Was {num(before)}</small>}</span>
      <button type="button" onClick={drop}>Undo</button>
    </div>
  );
}

/** Says why the number is not for this build, with a way on. */
export function Trouble() {
  const {error, canUndo, undo, retry} = useBuild();
  return error && (
    <div role="alert" className={css.error}>
      <p>{error}</p>
      {canUndo ? <button type="button" onClick={undo}>Undo the last change</button> : <button type="button" onClick={retry}>Try again</button>}
    </div>
  );
}

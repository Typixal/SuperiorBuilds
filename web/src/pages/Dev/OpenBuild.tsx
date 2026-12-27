import {readyBuild} from '../../engine/client';
import {useBuild} from '../../state/build';
import {Button} from '../../ui/Button';
import {CountUp} from '../../ui/CountUp';
import {Gain} from '../../ui/Gain';
import {Panel} from '../../ui/Panel';
import css from './Dev.module.css';

/** Drives the open build with the real engine and the browser's own storage. */
export function OpenBuild() {
  const {build, trial, result, working, error, notSaved, loading, canUndo, canRedo, ...act} = useBuild();
  const dps = result?.report.dps, levels = (trial?.build ?? build)?.classes[0]?.skills ?? {};
  return (
    <Panel title="The open build" aside={loading ? 'Looking' : working ? 'Working' : 'Ready'}>
      <p>{build ? build.name : 'No build is open.'}{trial && `, trying: ${trial.label}`}</p>
      <p className={css.dps}><b className="wide">{dps === undefined ? '?' : <CountUp value={dps} />}</b> DPS {result?.before != null && <Gain value={dps! - result.before} unit />}</p>
      <p>{Object.keys(levels).length} skills learned. {error} {notSaved}</p>
      <div className={css.line}>
        <Button onClick={() => { void readyBuild(0).then(act.open); }}>Open a ready build</Button>
        <Button disabled={!build} onClick={act.close}>Close it</Button>
        <Button disabled={!build} onClick={() => act.change(b => { delete b.classes[0]!.skills[Object.keys(b.classes[0]!.skills)[0]!]; })}>Drop a skill</Button>
      </div>
      <div className={css.line}>
        {trial ? <Button kind="main" onClick={act.keep}>Keep it</Button> : <Button kind="main" disabled={!build} onClick={() => act.tryIt(b => { b.classes[0]!.skills = {}; }, 'no skills')}>Try no skills</Button>}
        <Button disabled={!canUndo} onClick={act.undo}>Undo</Button>
        <Button disabled={!canRedo} onClick={act.redo}>Redo</Button>
      </div>
    </Panel>
  );
}

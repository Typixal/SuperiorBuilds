import {Link} from 'react-router';
import {wornIn} from '../../data/gear';
import {passiveOf, spellOf} from '../../data/picks';
import {useBuild} from '../../state/build';
import {Meter} from '../../ui/Meter';
import {halves, num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {Sprite} from '../../ui/Sprite';
import {Layout} from './Layout';
import {whyOf} from './results';
import {fixFor} from './review';
import css from './ReviewStep.module.css';
import {ShareBuild} from './ShareBuild';
import {UNKNOWN, useFrame} from './shared';
import {gearIn, inOrder, slotsOf} from './slots';

const GO = {back: {to: '/build/passives', name: 'Back to passives'}};
type Part = {name: string; icon: number | null};

export function ReviewStep() {
  const {result} = useBuild(), {build, catalog, look} = useFrame();
  if (!catalog) return <Layout {...GO} main={<Panel><p role="status" className={css.quiet}>Loading the parts of your build</p></Panel>} />;

  const slots = slotsOf(build), gear = [...slots.filter(s => s.on !== 'curio'), ...inOrder(slots.filter(s => s.on === 'curio'))].flatMap(slot => {
    const worn = wornIn(catalog, gearIn(build, slot));
    return worn ? [{name: `${slot.label}: ${worn.name}`, icon: worn.icon}] : [];
  });
  const picks = (all: {name: string; icon: number | null}[]) => all.map(({name, icon}) => ({name, icon}));
  return (
    <Layout {...GO} split="tiles"
      main={<>
        <Panel tight title="How it plays">
          {result ? <div className={css.plays}>{result.analysis.ratings.map(r => <Meter key={r.name} name={r.name} score={halves(r.score)} why={whyOf(r)} />)}</div> : <p className={css.quiet}>Working it out</p>}
        </Panel>
        <Parts title="Gear" to="/build/gear" of={gear} size={44} />
        <div className={css.pairs}>
          {build.classes.map((pick, n) => {
            const kind = catalog.classes.find(c => c.id === pick.id), skills = (kind?.skills ?? []).filter(s => pick.skills[s.name]).map(({name, icon}) => ({name: `${name}, rank ${pick.skills[name]}`, icon}));
            return <Parts key={n} title={kind ? `${kind.name} skills` : UNKNOWN} to={kind ? '/build/skills' : '/build/class'} onEdit={() => look(n)} of={skills} none={kind ? undefined : 'This site leaves this class out.'} />;
          })}
          {!build.classes.length && <Parts title="Skills" to="/build/class" of={[]} none="No class yet" />}
          <Parts title="Spells" to="/build/spells" of={picks(build.spells.map(s => spellOf(catalog, s.id) ?? {name: s.id, icon: null}))} />
          <Parts title="Passives" to="/build/passives" of={picks(build.passives.map(p => passiveOf(catalog, p.code) ?? {name: p.code, icon: null}))} />
        </div>
      </>}
      side={<>
        <ShareBuild build={build} />
        <Panel tight title="Fix these first">
          {!result ? <p className={css.quiet}>Working it out</p> : result.warnings.length ? (
            <ul className={css.fixes}>
              {result.warnings.map((warning, n) => {
                const fix = fixFor(build, warning, catalog.default_slots);
                return <li key={n}><div><b>{warning.place}</b><p>{warning.text}</p></div>{fix && <Link to={fix.to} onClick={() => fix.at !== undefined && look(fix.at)}>Fix<span className="sr"> {warning.place}</span></Link>}</li>;
              })}
            </ul>
          ) : <p className={css.quiet}>Nothing to fix. The pack allows all of this.</p>}
        </Panel>
        <Panel tight title="What it costs">
          {result ? <div className={css.costs}>{([['class points', result.cost.total], ['passive points', result.cost.passives], ['Power', result.cost.power]] as const).map(([name, value]) => <span key={name}><b className="wide">{num(value)}</b> {name}</span>)}</div>
            : <p className={css.quiet}>Working it out</p>}
        </Panel>
      </>} />
  );
}

/** The pictures of one part of the build, and the way to its step. */
function Parts({title, to, of, size = 40, none = 'None yet', onEdit}: {title: string; to: string; of: Part[]; size?: number; none?: string; onEdit?: () => void}) {
  return (
    <Panel tight title={title} aside={<Link to={to} onClick={onEdit} className={css.edit}>Edit<span className="sr"> {title}</span></Link>}>
      {of.length ? <ul className={css.parts}>{of.map(({name, icon}, n) => <li key={n} title={name}><Sprite icon={icon} name={name} size={size} alone /></li>)}</ul> : <p className={css.quiet}>{none}</p>}
    </Panel>
  );
}

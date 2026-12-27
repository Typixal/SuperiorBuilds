import {useMemo, useState} from 'react';
import {named, passiveKind, passiveOf, passiveText} from '../../data/picks';
import {fold} from '../../engine/logic.js';
import type {Catalog} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {useWhatIf} from '../../state/useWhatIf';
import {Button} from '../../ui/Button';
import {Counter} from '../../ui/Counter';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {Select} from '../../ui/Select';
import {Late, Layout} from './Layout';
import {conflict, takeOut} from './picks';
import {Amount, Fact, NoAmount, PickCard, PickList, useAdding, usePicks} from './PickStep';
import css from './PickStep.module.css';
import {useFrame} from './shared';

const GO = {back: {to: '/build/spells', name: 'Back'}, next: {to: '/build/review', name: 'review'}};

export function PassivesStep() {
  const {result, change} = useBuild(), {build, catalog} = useFrame(), {advanced} = usePrefs(), picks = usePicks('passives'), {base, tried, gone, remove} = picks;
  const {button, side} = useAdding('passives', 'Best for this build', catalog, picks);
  const without = useWhatIf(base, 'passives', {'': () => {}, ...Object.fromEntries(base.passives.map(p => [p.code, b => takeOut(b, 'passives', p.code)]))});
  if (!catalog) return <Layout {...GO} main={<Panel><p role="status" className={css.note}>Loading the passives</p></Panel>} />;

  const list = tried === undefined ? base.passives : build.passives, nodes = list.map(p => passiveOf(catalog, p.code));
  return (
    <Layout {...GO} split="tiles" side={side}
      main={<>
        <p className={css.total}><b className="wide">{result ? num(result.cost.passives) : '…'}</b> passive points used on keystones and notables</p>
        {button}
        {list.length > 0 ? (
          <PickList of="passives">
            {list.map((pick, n) => {
              const node = nodes[n], name = node?.name ?? pick.code, state = gone === n ? 'gone' : tried !== undefined && n >= base.passives.length ? 'new' : undefined;
              const all = without[''], less = without[pick.code], adds = state === 'new' ? result?.before != null ? result.report.dps - result.before : undefined : all && less && all.report.dps - less.report.dps;
              return (
                <PickCard key={n} name={name} icon={node?.icon ?? null} text={node ? passiveText(node) : ''} state={state} onRemove={() => remove(n, name)}
                  note={node && conflict(node, nodes.slice(0, n).filter(o => o !== undefined))}
                  facts={node && <><Fact>{passiveKind(node)}</Fact><Fact name="Costs">{node.points} points</Fact></>}
                  end={adds == null ? <NoAmount>…</NoAmount> : <Amount><Gain value={adds} /></Amount>}>
                  {node && node.choices.length > 1 && state !== 'gone' && (
                    <Select label={`${name} gives`} value={String(pick.choice)} options={node.choices.map((c, i) => ({value: String(i), name: c.name}))}
                      onChange={value => change(b => { const at = b.passives[gone !== undefined && n > gone ? n - 1 : n]; if (at) at.choice = Number(value); })} />
                  )}
                </PickCard>
              );
            })}
          </PickList>
        ) : <p className={css.empty}><b>No passives yet.</b> Keystones and notables are the big ones, and they decide how the build plays.</p>}
        {list.length > 0 && <p className={css.note}>Costs are for the node alone, without the path to it.</p>}
      </>}
      below={advanced && <Late><SmallNodes catalog={catalog} /></Late>} />
  );
}

const STEP = 24, ANY = 'Any tree';

/** The small passives that one passes on the way to the large ones. */
function SmallNodes({catalog}: {catalog: Catalog}) {
  const {change} = useBuild(), {build} = useFrame(), [text, setText] = useState(''), [tree, setTree] = useState(ANY), [shown, setShown] = useState(STEP);
  const trees = useMemo(() => [...new Set(catalog.small.map(s => named(s.tree)))].sort(), [catalog]);
  // Those in the build come first. The order stays while the player presses on them, so that nothing moves away.
  const all = useMemo(() => {
    const words = fold(text.trim()), found = catalog.small.filter(s => (tree === ANY || named(s.tree) === tree) && fold(s.name).includes(words));
    return found.sort((a, b) => Number(!!build.small[b.id]) - Number(!!build.small[a.id]) || a.name.localeCompare(b.name, undefined, {numeric: true}));
  }, [catalog, text, tree]);
  const kinds = Object.values(build.small).filter(Boolean).length;
  return (
    <Panel tight title="Small nodes on the way" aside={kinds > 0 && `${kinds} ${kinds === 1 ? 'kind' : 'kinds'} taken`}>
      <p className={css.panelNote}>Set how many of each you pass through. They cost points too, which the number above leaves out.</p>
      <div className={css.find}>
        <Field search label="Name" placeholder="Name" value={text} onChange={value => { setText(value); setShown(STEP); }} />
        <Select label="Tree" value={tree} onChange={value => { setTree(value); setShown(STEP); }} options={[ANY, ...trees]} />
      </div>
      {all.length > 0 ? (
        <ul className={css.small}>
          {all.slice(0, shown).map(s => {
            const have = build.small[s.id] ?? 0;
            return <li key={s.id} className={have ? css.taken : undefined}><span><b>{s.name}</b><small>{named(s.tree)}, up to {s.max}</small></span><Counter name={s.name} value={have} most={s.max} onChange={count => change(b => { if (count) b.small[s.id] = count; else delete b.small[s.id]; })} /></li>;
          })}
        </ul>
      ) : <p className={css.note} role="status">No small node has that in its name.</p>}
      {all.length > shown && <div className={css.more}><Button onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, all.length - shown)} more</Button></div>}
    </Panel>
  );
}

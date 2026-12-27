import {useRef, useState} from 'react';
import type {ClassCard} from '../../data/load';
import type {Build, ClassPick} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useWhatIf} from '../../state/useWhatIf';
import {Button} from '../../ui/Button';
import {ClassArt} from '../../ui/ClassArt';
import {ClassTile} from '../../ui/ClassTile';
import {Gain} from '../../ui/Gain';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {tint} from '../../ui/tint';
import css from './ClassStep.module.css';
import {UNKNOWN, useFrame} from './shared';
import {Late, Layout} from './Layout';

const PLACES = ['Main', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
const placeOf = (n: number) => PLACES[n] ? `${PLACES[n]} class` : `Class ${n + 1}`;

export function ClassStep() {
  const {build: kept, trial, result, change, tryIt, keep, drop} = useBuild(), {build, classes, catalog, at, look} = useFrame();
  const [all, setAll] = useState(false), list = useRef<HTMLDivElement>(null);
  const known = (id?: string) => classes.find(c => c.id === id), main = known(build.classes[0]?.id), card = known(build.classes[at]?.id);
  const kind = (id?: string) => catalog?.classes.find(c => c.id === id), own = kind(main?.id)?.pairs ?? [];
  // Some pairs are written down only with the other class. Those show if it is in the build already.
  const others = build.classes.filter((c, n) => n && c.id !== main?.id && !own.some(([id]) => id === c.id)).flatMap(c => kind(c.id)?.pairs.filter(([id]) => id === main?.id).map(([, why]): [string, string] => [c.id, why]) ?? []);
  const pairs = [...new Map([...others, ...own])];
  const showAll = classes.length > 0 && (all || !main), added = (id: string) => build.classes.findIndex(c => c.id === id);

  /** The class as it is tried out: with all of its skills. */
  const whole = (id: string): ClassPick => ({id, skills: Object.fromEntries(kind(id)?.skills.map(s => [s.name, 5]) ?? []), picks: [], mastery: []});
  const empty: ClassPick = {id: '', skills: {}, picks: [], mastery: []};
  // Without the catalog there are no pairs yet, so the question changes when it arrives.
  const answers = useWhatIf(kept!, `${main?.id} ${own.length}`, {
    now: () => {},
    ...Object.fromEntries(own.filter(([id]) => !kept!.classes.some(c => c.id === id)).map(([id]) => [id, (b: Build) => { b.classes.push(whole(id)); }])),
  });
  // Only the number of classes counts for the Power, so an empty one will do.
  const more = useWhatIf(build, 'more', {more: b => { b.classes.push(empty); }}).more?.cost.power;

  const tried = trial?.key?.startsWith('class ') ?? false;
  function pick(id: string) {
    const there = added(id);
    if (there >= 0) return look(there);
    if (!catalog) return;
    // Something else on trial, such as an item, stays.
    if (!tried) keep();
    tryIt(b => { b.classes.push(whole(id)); }, known(id)!.name, {key: `class ${id}`});
    look(kept!.classes.length);
  }
  function add() {
    keep();
    setAll(true);
    setTimeout(() => {
      list.current?.scrollIntoView({block: 'nearest'});
      list.current?.querySelector('button')?.focus();
    });
  }
  const latest = tried && at >= kept!.classes.length, remove = () => latest ? drop() : change(b => { b.classes.splice(at, 1); });

  return (
    <Layout back={{to: '/build/start', name: 'Start over'}} next={{to: '/build/skills', name: 'skills'}}
      main={<>
        <div role="group" aria-label="Classes in this build" className={css.picked}>
          {build.classes.map((c, n) => <Picked key={n} n={n} card={known(c.id)} selected={n === at} onClick={() => look(n)} />)}
          <button type="button" className={[css.card, css.add, build.classes.length > 1 && css.small, build.classes.length % 3 === 2 && css.row].filter(Boolean).join(' ')} onClick={add}>
            <Icon name="plus" size={26} />
            <span className={css.text}><b>{['Pick a main class', 'Add a second class'][build.classes.length] ?? 'Add a class'}</b>{more !== undefined && <span>{more ? `Needs ${more} Power` : 'It sets your weapon'}</span>}</span>
          </button>
        </div>
        <Late>
          <div ref={list}>
            {showAll ? (
              <Panel small title={`All ${classes.length} classes`}>
                <p className={css.note}>A class you add comes with every skill at rank 5. You can lower them in the next step.</p>
                <div className={css.all}>{classes.map(c => <ClassTile key={c.id} title={c.name} sub={c.role} lock={c.lock} color={c.color} icons={c.icons} selected={added(c.id) >= 0} onClick={() => pick(c.id)} />)}</div>
                {main && <Button wide onClick={() => setAll(false)}>Show only what pairs well</Button>}
              </Panel>
            ) : main && (
              <Panel small title={`Pairs well with ${main.name}`}>
                <p className={css.note}>DPS change with every new skill at rank 5. Executes and utility are not in that number, so read the reason too.</p>
                <div className={css.pairs}>
                  {pairs.map(([id, why]) => {
                    const c = known(id), now = answers.now, then = answers[id];
                    return c && (
                      <button key={id} type="button" aria-pressed={added(id) >= 0} onClick={() => pick(id)}>
                        <span className={css.art}><ClassArt icons={c.icons} line={false} /></span>
                        <span className={css.why}><b>{c.name}</b><span>{why}</span></span>
                        <span className={css.gain}>{added(id) >= 0 ? 'In build' : now && then && <Gain value={then.report.dps - now.report.dps} />}</span>
                      </button>
                    );
                  })}
                </div>
                <Button wide onClick={() => setAll(true)}>See all {classes.length} classes</Button>
              </Panel>
            )}
          </div>
        </Late>
      </>}
      side={build.classes.length > 0 && <>
        <section className={css.about}>
          <h3 className="wide">{card?.name ?? UNKNOWN}</h3>
          <p>{card?.pitch ?? 'This site leaves this class out. It still counts in your build until you remove it.'}</p>
          {card && <p className={css.tags}>{card.tags.join(', ')}</p>}
          {card?.lock && <p className={css.lock}>{card.lock}</p>}
          {at > 0 && (
            <div className={css.acts}>
              {latest ? <Button kind="quiet" onClick={keep}>Keep this class</Button>
                : <Button kind="quiet" onClick={() => { change(b => { b.classes.unshift(...b.classes.splice(at, 1)); }); look(0); }}>Make it the main class</Button>}
              <Button kind="quiet" onClick={remove}>Remove this class</Button>
            </div>
          )}
          {at === 0 && build.classes.length > 1 && <div className={css.acts}><Button kind="quiet" onClick={remove}>Remove this class</Button></div>}
        </section>
        {card && <Panel small title="Good at"><ul className={css.points}>{card.strengths.map(text => <li key={text}><b aria-hidden="true">+</b>{text}</li>)}</ul></Panel>}
        {card && <Panel small title="Watch out for"><ul className={`${css.points} ${css.watch}`}>{card.watchOut.map(text => <li key={text}><b aria-hidden="true">!</b>{text}</li>)}</ul></Panel>}
        {result && <Panel small title="What it costs"><p className={css.cost}><span><b>{num(result.cost.total)}</b> class points</span><span><b>{num(result.cost.power)}</b> Power</span></p></Panel>}
      </>} />
  );
}

/** A class of the build. The first two are large. */
function Picked({n, card, selected, onClick}: {n: number; card?: ClassCard; selected: boolean; onClick: () => void}) {
  const small = n > 1;
  return (
    <button type="button" className={small ? `${css.card} ${css.small}` : css.card} aria-pressed={selected} onClick={onClick} {...tint(card?.color)}>
      <span className={css.top}><ClassArt icons={card?.icons ?? []} /></span>
      <span className={css.text}><span>{placeOf(n)}</span> <b>{card?.name ?? UNKNOWN}</b> {card && <span>{card.role}{!small && `, ${card.weapon}`}</span>}</span>
    </button>
  );
}

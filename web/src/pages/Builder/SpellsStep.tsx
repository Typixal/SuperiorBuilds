import {manaAt, spellDoubt, spellOf} from '../../data/picks';
import {short} from '../../engine/logic.js';
import type {Catalog, SpellPick} from '../../engine/types';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {Counter} from '../../ui/Counter';
import {NumberField} from '../../ui/NumberField';
import {Panel} from '../../ui/Panel';
import {Late, Layout} from './Layout';
import {Amount, Fact, NoAmount, PickCard, PickList, useAdding, usePicks} from './PickStep';
import css from './PickStep.module.css';
import {useFrame} from './shared';

const GO = {back: {to: '/build/gear', name: 'Back'}, next: {to: '/build/passives', name: 'passives'}};
/** What the engine takes at most. The pack stops earlier, but rings raise it. */
const HIGHEST = 255;

export function SpellsStep() {
  const {result} = useBuild(), {build, catalog} = useFrame(), {advanced} = usePrefs(), picks = usePicks('spells'), {base, tried, gone, remove} = picks;
  const {button, side} = useAdding('spells', 'Most damage to add', catalog, picks);
  if (!catalog) return <Layout {...GO} main={<Panel><p role="status" className={css.note}>Loading the spells</p></Panel>} />;

  // A spell that is gone on trial still says what it did.
  const list = tried === undefined ? base.spells : build.spells, now = gone === undefined ? result : result?.was ?? result;
  const card = (pick: SpellPick, n: number) => {
    const spell = spellOf(catalog, pick.id), name = spell?.name ?? pick.id, nth = list.slice(0, n).filter(s => s.id === pick.id).length;
    const line = now?.report.spells.filter(s => s.id === pick.id)[nth], mana = spell && manaAt(spell, pick.level);
    return (
      <PickCard key={n} name={name} icon={spell?.icon ?? null} text={spell?.text ?? ''} state={gone === n ? 'gone' : tried !== undefined && n >= base.spells.length ? 'new' : undefined} onRemove={() => remove(n, name)}
        note={line && spell && spellDoubt(spell)}
        facts={<><Fact name="Level">{pick.level}{spell && spell.max > 0 && ` of ${spell.max}`}</Fact>{spell?.cooldown != null && <Fact name="Cooldown">{spell.cooldown}s</Fact>}{mana != null && <Fact name="Mana">{mana}</Fact>}</>}
        end={line ? <Amount>{short(line.dps)}</Amount> : <NoAmount>{!now ? '…' : now.report.no_damage.includes(name) ? 'Utility' : now.report.uncounted.some(t => t.startsWith(name)) ? 'No numbers' : '…'}</NoAmount>} />
    );
  };
  return (
    <Layout {...GO} split="tiles" side={side}
      main={<>
        {button}
        {list.length > 0 ? <PickList of="spells">{list.map(card)}</PickList> : <p className={css.empty}><b>No spells yet.</b> Pick one that adds damage, or one that heals, protects or moves you.</p>}
      </>}
      below={advanced && list.length > 0 && <Late><Levels catalog={catalog} /></Late>} />
  );
}

/** How high each spell is, and how much of it lands. */
function Levels({catalog}: {catalog: Catalog}) {
  const {change, result} = useBuild(), {build} = useFrame();
  return (
    <Panel tight title="Levels and hits">
      <p className={css.panelNote}>The engine casts what is ready, strongest first, and swings the weapon in between. Lower the hits if some of them miss: 0.5 counts half.</p>
      <ul className={css.levels}>
        {build.spells.map((pick, n) => {
          const name = spellOf(catalog, pick.id)?.name ?? pick.id, nth = build.spells.slice(0, n).filter(s => s.id === pick.id).length, line = result?.report.spells.filter(s => s.id === pick.id)[nth];
          return (
            <li key={n}>
              <div><b>{name}</b><p>{line ? `${line.hits > 1 ? `${short(line.hits)} hits, ` : ''}${short(line.cast)} per cast, ${line.casts} cast${line.casts === 1 ? '' : 's'} a minute` : 'Adds nothing to the damage.'}</p></div>
              <span className={css.level}>Level<Counter name={name} value={pick.level} least={1} most={HIGHEST} onChange={level => change(b => { b.spells[n]!.level = level; })} /></span>
              {line && <div className={css.hits}><NumberField label={<>Hits <span className="sr">of {name} </span>that land</>} value={pick.hits} onSet={hits => change(b => { b.spells[n]!.hits = hits ?? 1; })} /></div>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

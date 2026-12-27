import {useSearchParams} from 'react-router';
import type {ClassCard} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {newBuild, starter} from '../../engine/client';
import type {Build} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {Chip, Chips} from '../../ui/Chip';
import {ClassArt} from '../../ui/ClassArt';
import {ClassTile} from '../../ui/ClassTile';
import {Failed} from '../../ui/Failed';
import {useAccent} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import {Back} from './Back';
import css from './Pick.module.css';

type By = 'class' | 'playstyle' | 'weapon' | 'blank';
const WORDS: Record<By, [title: string, text: string]> = {
  class: ['Pick a class', 'You get a working build to change.'],
  playstyle: ['Pick a playstyle', 'Then pick a class that plays that way. You get a working build to change.'],
  weapon: ['Pick a weapon', 'Each class trains one kind of weapon. You get a working build to change.'],
  blank: ['Start a blank build', 'Pick a main class. Everything else stays empty.'],
};
const STYLES: Record<string, string> = {
  Melee: 'Fight up close', Ranged: 'Fight from a distance', Magic: 'Fight with spells', Mobile: 'Dash, leap and reposition', Companion: 'A creature fights beside you',
  Support: 'Heal and strengthen allies', Stealth: 'Hide, then strike', Control: 'Slow, stun and hold enemies', Affliction: 'Bleeds, poisons and curses',
  Summoner: 'Raise a group to fight for you', Tank: 'Take hits and stay standing', Utility: 'Tools beyond fighting',
};
const ALL = 'All weapons';
const WEAPONS = [ALL, 'Swords', 'Daggers and sickles', 'Polearms', 'Axes and hammers', 'Fist weapons', 'Bows and crossbows', 'Guns', 'Thrown weapons', 'Whips and hooks'];

/** All classes to choose from, with a filter for the playstyle or the weapon. The address keeps the filter and the class. */
export function Pick({by}: {by: By}) {
  const [title, text] = WORDS[by];
  useTitle(title);
  const {list: classes = [], error, retry} = useList(lists.classes), [params, setParams] = useSearchParams();
  const weapon = by === 'weapon', filters = weapon ? WEAPONS : by === 'playstyle' ? Object.keys(STYLES) : [];
  const show = filters.find(name => name === params.get('show')) ?? filters[0];
  const fits = (c: ClassCard, name = show) => !name || name === ALL || (weapon ? c.weaponKind === name : c.tags.includes(name));
  const list = classes.filter(c => fits(c));
  if (weapon) list.sort((a, b) => a.weapon.localeCompare(b.weapon));
  const wanted = params.get('class') ?? 'bloodripper', chosen = list.find(c => c.id === wanted) ?? list[0];
  useAccent(chosen?.color);
  const note = (name: string, value: string) => setParams(now => { now.set(name, value); return now; }, {replace: true, preventScrollReset: true});

  return (
    <div className={`${css.page} ${filters.length ? css.three : ''}`}>
      <Back title={title}>{text}</Back>
      {error && <Failed error={error} retry={retry} />}
      {classes.length > 0 && filters.length > 0 && (
        <>
          <div role="group" aria-label={weapon ? 'Weapon' : 'Playstyle'} className={css.filters}>
            {filters.map(name => (
              <button key={name} type="button" aria-pressed={name === show} onClick={() => note('show', name)}>
                <span><b>{name}</b>{!weapon && <span>{STYLES[name]}</span>}</span><span>{classes.filter(c => fits(c, name)).length}</span>
              </button>
            ))}
          </div>
          <div className={css.chips}><Chips label={weapon ? 'Weapon' : 'Playstyle'}>{filters.map(name => <Chip key={name} on={name === show} onClick={() => note('show', name)}>{name}</Chip>)}</Chips></div>
        </>
      )}
      <section aria-label="Classes" className={css.classes}>
        {list.map(c => (
          <ClassTile key={c.id} title={weapon ? c.weapon : c.name} sub={weapon ? c.name : c.role} lock={c.lock} color={c.color} icons={c.icons}
            selected={c === chosen} onClick={() => note('class', c.id)} />
        ))}
      </section>
      {chosen && <Chosen key={chosen.id} card={chosen} blank={by === 'blank'} />}
    </div>
  );
}

async function blankBuild(card: ClassCard): Promise<Build> {
  return {...await newBuild(), name: `New ${card.name} build`, classes: [{id: card.id, skills: {}, picks: [], mastery: []}]};
}
/** The engine puts the class behind the name of the build. */
const starterBuild = async (card: ClassCard): Promise<Build> => ({...await starter(card.id), name: card.starter.name});

/** What the class is about, and the button that starts with it. On phones a bar at the bottom. */
function Chosen({card, blank}: {card: ClassCard; blank: boolean}) {
  const {open} = useBuild(), {busy, error, run} = useOpen();
  return (
    <aside aria-label="Chosen class" className={css.chosen}>
      <div className={css.art}><ClassArt icons={card.icons} line={false} /></div>
      <div className={css.about}>
        <div className={css.name}>
          <h2 className="wide">{card.name}</h2>
          <p>{card.role}<span className={css.long}>, {card.weapon}</span></p>
          {card.lock && <span className={css.lock}>{card.lock}</span>}
        </div>
        <p className={css.pitch}>{card.pitch}</p>
        <div className={css.long}><h3>Good at</h3><ul>{card.strengths.map(text => <li key={text}><b aria-hidden="true">+</b>{text}</li>)}</ul></div>
        <div className={css.long}><h3>Watch out for</h3><ul className={css.watch}>{card.watchOut.map(text => <li key={text}><b aria-hidden="true">!</b>{text}</li>)}</ul></div>
        <div className={`${css.long} ${css.with}`}>
          <h3>{blank ? 'Starts empty' : `Starter build: ${card.starter.name}`}</h3>
          <p>{blank ? 'No skills, gear, spells or passives. You choose every one.' : card.starter.why}</p>
        </div>
        {error && <p role="alert" className={css.error}>{error}</p>}
        <Button kind="main" wide disabled={busy} onClick={() => void run(() => blank ? blankBuild(card) : starterBuild(card), open, '/build/class')}>
          {blank ? 'Start blank as' : 'Start as'} {card.name}
        </Button>
      </div>
    </aside>
  );
}

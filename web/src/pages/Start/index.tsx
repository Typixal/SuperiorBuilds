import {useMemo, type ReactNode} from 'react';
import {Link} from 'react-router';
import type {ClassCard, Start as StartList} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {useBuild} from '../../state/build';
import {Failed} from '../../ui/Failed';
import {Icon, type IconName} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Sprite} from '../../ui/Sprite';
import {tint} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import css from './Start.module.css';
import {useTurns, type Face, type Turn} from './turns';

/** Words for wide screens and for phones. */
const Two = ({long, short}: {long: string; short: string}) => <><span className={css.long}>{long}</span><span className={css.short}>{short}</span></>;

/** The first picture of these classes is dark, the second is not. */
const SECOND = ['kensei', 'bloodripper'];
const WAYS: {to: string; title: string; text: ReactNode; best: string}[] = [
  {to: 'class', title: 'Class', text: 'See all 24 and what each is good at.', best: 'Best if you are new to the pack'},
  {to: 'playstyle', title: 'Playstyle', text: <>Say how you like to fight<span className={css.long}>, then see the classes that do it</span>.</>, best: 'Best if you know what you enjoy'},
  {to: 'weapon', title: 'Weapon', text: <>Start from <Two long="the weapon" short="what" /> you want to hold.</>, best: 'Best if you have a favorite'},
];

export function Start() {
  useTitle('Start a build');
  const classes = useList(lists.classes), start = useList(lists.start), failed = [classes, start].find(list => list.error);
  return (
    <div className={css.page}>
      <div className={css.head}>
        <div><h1 className="wide">How do you want to start?</h1><p><span className={css.long}>Pick one. </span>You can change every part <span className={css.long}>of the build </span>later.</p></div>
        <CarryOn classes={classes.list ?? []} />
      </div>
      {failed && <Failed error={failed.error!} retry={() => { classes.retry(); start.retry(); }} />}
      {classes.list && start.list ? <Ways classes={classes.list} weapons={start.list.weapons} /> : <Cards />}
      <div className={css.small}>
        <Small to="import" icon="download" title="Import a build" text={<>Paste a <span className={css.long}>build </span>code or a Discord message.</>} />
        <Small to="blank" icon="plus" title="Blank build" text={<>Every slot empty.<span className={css.long}> Best if you already know the pack.</span></>} />
      </div>
    </div>
  );
}

function Small({to, icon, title, text}: {to: string; icon: IconName; title: string; text: ReactNode}) {
  return <Link to={to} className={css.card}><span className={css.icon}><Icon name={icon} /></span><span><b>{title}</b><span>{text}</span></span></Link>;
}

/** The way back to the open build, or on a new visit to the last one. */
function CarryOn({classes}: {classes: ClassCard[]}) {
  const {build, result} = useBuild();
  if (!build) return null;
  const known = build.classes.map(pick => classes.find(c => c.id === pick.id)).filter(c => c !== undefined);
  const icons = known.length > 1 ? known.slice(0, 2).flatMap(c => c.icons.slice(0, 2)) : known[0]?.icons.slice(1, 2) ?? [];
  return (
    <Link to="/build/gear" className={`${css.card} ${css.carry}`}>
      {icons.length > 0 && <span className={icons.length > 1 ? css.four : css.one} aria-hidden="true">{icons.map((icon, n) => <Sprite key={n} icon={icon} name="" size="fill" bare />)}</span>}
      <span className={css.name}><span>Carry on with</span> <b>{build.name}</b></span>
      <span className={css.dps}><b>{result ? num(result.report.dps) : ' '}</b><span>DPS</span></span>
    </Link>
  );
}

function Ways({classes, weapons}: {classes: ClassCard[]; weapons: StartList['weapons']}) {
  const sets = useMemo<Face[][]>(() => {
    const face = (c: ClassCard, name: string) => ({name, icon: c.icons[SECOND.includes(c.id) ? 1 : 0]!, color: c.color});
    return [classes.map(c => face(c, c.name)), classes.flatMap(c => c.tags.map(tag => face(c, tag))), weapons];
  }, [classes, weapons]);
  const first = [sets[0]!.find(f => f.name === 'Bloodripper'), sets[1]!.find(f => f.name === 'Stealth'), sets[2]![0]].map((f, n) => f ?? sets[n]![0]!);
  return <Cards turns={useTurns(sets, first)} />;
}

const Cards = ({turns}: {turns?: Turn[]}) => (
  <div className={css.ways}>
    {WAYS.map((way, n) => (
      <Link key={way.to} to={way.to} className={css.card}>
        <span className={way.to === 'weapon' ? `${css.faces} ${css.weapon}` : css.faces} data-faces aria-hidden="true">
          {turns && <><Picture face={turns[n]!.back} /><Picture face={turns[n]!.front} shown={turns[n]!.shown} /></>}
        </span>
        <span className={css.text}><b className="wide">{way.title}</b><span>{way.text}</span><span className={css.best}>{way.best}</span></span>
      </Link>
    ))}
  </div>
);

const Picture = ({face, shown}: {face: Face; shown?: boolean}) => (
  <span className={css.face} data-shown={shown} {...tint(face.color)}><span className={css.pic}><Sprite icon={face.icon} name="" size="fill" bare /></span><b>{face.name}</b></span>
);

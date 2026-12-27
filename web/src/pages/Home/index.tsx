import {useId, useState, type ReactNode} from 'react';
import {Link} from 'react-router';
import type {ClassCard, ReadyBuild} from '../../data/load';
import {classLine, firstSentence} from '../../data/names';
import {lists, useList} from '../../data/useList';
import {BuildCard} from '../../ui/BuildCard';
import {Button} from '../../ui/Button';
import {Card} from '../../ui/Card';
import {Chip, Chips} from '../../ui/Chip';
import {Failed} from '../../ui/Failed';
import {num} from '../../ui/number';
import {PairArt} from '../../ui/PairArt';
import {useAccent} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import css from './Home.module.css';
import {YourBuilds} from './YourBuilds';

const ANY = 'Any playstyle', STYLES = [ANY, 'Melee', 'Ranged', 'Magic', 'Companion', 'Support', 'Stealth', 'Tank'];
const LOOK = [
  ['items', 'Items', 'Weapons, armor, curios and tools'], ['spells', 'Spells', 'Damage, cooldown and mana'],
  ['passives', 'Passives', 'Keystones, notables and costs'], ['skills', 'Skills', 'Every skill of all 24 classes'],
] as const;

export function Home() {
  useTitle(null);
  const builds = useList(lists.builds), classes = useList(lists.classes), start = useList(lists.start);
  const [example, setExample] = useState('execution-chain'), [style, setStyle] = useState(ANY);
  const all = builds.list ?? [], cards = classes.list ?? [], ready = all.filter(b => b.kind === 'class').sort((a, b) => b.dps - a.dps);
  const shown = all.find(b => b.slug === example), main = cards.find(c => c.id === shown?.classes[0]);
  useAccent(main?.color);
  const failed = [builds, classes, start].find(list => list.error);

  function another() {
    const others = ready.filter(b => b.slug !== example);
    setExample(others[Math.floor(Math.random() * others.length)]!.slug);
  }
  return (
    <div className={css.page}>
      <div className={css.hero}>
        <div className={css.top}>
          <div className={css.intro}>
            <h1 className="wide">Make your Superior RPG build</h1>
            <p>Pick a class and get a working build. Swap anything in it and see the damage change.</p>
            <div className={css.ways}><Button kind="main" to="/build/start">Start a build</Button><Button to="/build/start/import">Import a build</Button></div>
          </div>
          <Example build={shown} classes={cards} another={another} />
        </div>
      </div>

      <YourBuilds classes={cards} />
      {failed && <div className={css.section}><Failed error={failed.error!} retry={() => { for (const list of [builds, classes, start]) if (list.error) list.retry(); }} /></div>}

      <Section title="Ready builds" aside={all.length > 0 && <Link to="/builds">See all {all.length}</Link>}>
        <Chips label="Playstyle">{STYLES.map(name => <Chip key={name} on={name === style} onClick={() => setStyle(name)}>{name}</Chip>)}</Chips>
        <div className={css.builds}>
          {ready.filter(b => style === ANY || cards.find(c => c.id === b.classes[0])?.tags.includes(style)).slice(0, 8).map(b => <BuildCard key={b.slug} build={b} classes={cards} />)}
        </div>
      </Section>

      <Section title="Look something up" aside={<Link to="/commands">Testing commands</Link>}>
        <div className={css.look}>
          {LOOK.map(([type, name, text]) => (
            <Card key={type} to={`/database/${type}`}><b className="wide">{start.list ? num(start.list.counts[type]) : ' '}</b><b>{name}</b><span>{text}</span></Card>
          ))}
        </div>
      </Section>
    </div>
  );
}

export function Section({title, aside, className = '', children}: {title: string; aside?: ReactNode; className?: string; children: ReactNode}) {
  const id = useId();
  return (
    <section className={`${css.section} ${className}`} aria-labelledby={id}>
      <div className={css.head}><h2 id={id} className="wide">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

function Example({build, classes, another}: {build?: ReadyBuild; classes: ClassCard[]; another: () => void}) {
  return (
    <section className={css.example} aria-label="Example build">
      <PairArt ids={build?.classes ?? []} classes={classes} fade />
      <div className={css.about} aria-live="polite">
        <div className={css.name}><span>{build && classLine(build.classes, classes)}</span><h2 className="wide">{build?.name}</h2></div>
        {build && <div className={css.dps}><b className="wide">{num(build.dps)}</b><span>DPS</span></div>}
        <p>{firstSentence(build?.why[0])}</p>
      </div>
      <div className={css.do}><Button to={build ? `/builds/${build.slug}` : '/builds'}>See this build</Button><Button disabled={!build} onClick={another}>Show another</Button></div>
    </section>
  );
}

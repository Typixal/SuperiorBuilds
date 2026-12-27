import {useEffect, useState, type ReactNode} from 'react';
import {load, type ClassCard} from '../../data/load';
import {Button} from '../../ui/Button';
import {Card} from '../../ui/Card';
import {Chip, Chips} from '../../ui/Chip';
import {ClassArt} from '../../ui/ClassArt';
import {CountUp} from '../../ui/CountUp';
import {Dialog} from '../../ui/Dialog';
import {Empty} from '../../ui/Empty';
import {Field} from '../../ui/Field';
import {Gain} from '../../ui/Gain';
import {Meter} from '../../ui/Meter';
import {Panel, Well} from '../../ui/Panel';
import {Row} from '../../ui/Row';
import {Segmented} from '../../ui/Segmented';
import {Select} from '../../ui/Select';
import {Sheet} from '../../ui/Sheet';
import {SplitBar} from '../../ui/SplitBar';
import {Sprite} from '../../ui/Sprite';
import {Term} from '../../ui/Term';
import {tint} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import css from './Dev.module.css';
import {OpenBuild} from './OpenBuild';

const ROWS = [{name: 'Enigma', icon: 0, gain: 1530}, {name: 'Blood Echo', icon: 3, gain: 0}, {name: 'Celestial Jellyfish Mask', icon: null, gain: -12}];
const PARTS = [[{name: 'Diamond War Sickle', share: 0.7}, {name: 'Harvest', share: 0.16}, {name: 'Blood Needles', share: 0.1}, {name: 'Blood Slash', share: 0.04}], [{name: 'Enigma', share: 0.98}, {name: 'Harvest', share: 0.02}]];

export function Dev() {
  useTitle('Components');
  const [classes, setClasses] = useState<ClassCard[]>([]), [id, setId] = useState('bloodripper');
  const [mode, setMode] = useState('simple'), [view, setView] = useState('cards'), [kind, setKind] = useState(0), [pick, setPick] = useState(0);
  const [sort, setSort] = useState('Featured'), [text, setText] = useState(''), [tried, setTried] = useState(false), [open, setOpen] = useState<'dialog' | 'sheet' | null>(null);
  useEffect(() => { load('classes').then(setClasses); }, []);
  const chosen = classes.find(c => c.id === id), icons = chosen?.icons ?? [], inside: ReactNode = (
    <div className={css.inside}><p>Try the keys Tab and Escape.</p><Field label="Name" named value={text} onChange={setText} /><Button kind="main" wide onClick={() => setOpen(null)}>Done</Button></div>
  );
  return (
    <div className={css.page} {...tint(chosen?.color)}>
      <h1 className="wide">Components</h1>
      <Select label="Class colour" named value={id} onChange={setId} options={[{value: '', name: 'None'}, ...classes.map(c => ({value: c.id, name: c.name}))]} />
      <div className={css.grid}>
        <Panel title="Buttons">
          <div className={css.line}><Button kind="main">Next: gear</Button><Button>Import a build</Button><Button kind="quiet">Copy</Button><Button disabled>Not now</Button></div>
          <div className={css.line}><Button onClick={() => setOpen('dialog')}>Open the dialog</Button><Button onClick={() => setOpen('sheet')}>Open the sheet</Button><Button to="/builds">A link</Button></div>
        </Panel>
        <Panel title="Switches and filters">
          <div className={css.line}>
            <Segmented label="Builder mode" value={mode} onChange={setMode} options={[{value: 'simple', name: 'Simple'}, {value: 'advanced', name: 'Advanced'}]} />
            <Segmented label="View" value={view} onChange={setView} options={[{value: 'cards', name: 'Cards'}, {value: 'table', name: 'Table'}]} />
          </div>
          <div className={css.line}><Chips label="Kind of build">{['All builds', 'Class builds', 'Class pairs', 'Guide builds'].map((name, n) => <Chip key={name} on={n === kind} count={[65, 24, 5, 11][n]} onClick={() => setKind(n)}>{name}</Chip>)}</Chips></div>
          <div className={css.fields}><Field label="Name, class or effect" placeholder="Name, class or effect" search value={text} onChange={setText} /><Select label="Sort by" value={sort} onChange={setSort} options={['Featured', 'Most damage', 'Name']} /></div>
        </Panel>
        <Panel title="Numbers" aside="Change in DPS">
          <p className={css.dps}><b className="wide" data-testid="count"><CountUp value={tried ? 2294 : 764} /></b> DPS</p>
          <SplitBar parts={PARTS[tried ? 1 : 0]!} />
          <div className={css.line}><Gain value={1530} unit /><Gain value={-12} unit /><Gain value={0} unit /><Button kind="quiet" onClick={() => setTried(!tried)}>Change the number</Button></div>
        </Panel>
        <Panel title="How it plays">
          <div className={css.stack}>
            <Meter name="Damage" score={5} why="764 DPS on a training dummy" />
            <Meter name="Toughness" score={2.5} word="Fair" why="32.5 health, 13 armor, 33% dodge" average={3.1} />
            <Meter name="Control" score={0} word="None found" why="Nothing that stops enemies" />
          </div>
        </Panel>
        <Panel title="Rows">{ROWS.map((r, n) => <Row key={r.name} selected={n === pick} onClick={() => setPick(n)} start={<Sprite icon={r.icon} name={r.name} size={48} />} title={r.name} sub="Sword, Simply Swords" end={<Gain value={r.gain} />} />)}</Panel>
        <Panel title="Pictures and words">
          <div className={css.line}><Sprite icon={icons[0] ?? null} name="Ripping Flesh" size={64} alone /><Sprite icon={0} name="Rage of Stars" size={60} pad={8} /><Sprite icon={null} name="Celestial Jellyfish Mask" size={48} /><Sprite icon={0} name="Rage of Stars" size={96} bare /></div>
          <Well><p>Melee hits have a 5% chance to add 1 level of <Term meaning="Each level makes the target take more damage from Bleeding. It wears off after a few seconds.">Laceration</Term> for 2s.</p></Well>
        </Panel>
        <div className={css.cards}>
          {classes.slice(0, 3).map(c => <Card key={c.id} to={`/classes/${c.id}`} color={c.color} top={<ClassArt icons={c.icons} />}><b>{c.name}</b><br />{c.role}</Card>)}
        </div>
        <OpenBuild />
        <Panel><Empty text="No build fits all of that."><Button>Clear the filters</Button></Empty></Panel>
      </div>
      {open === 'dialog' && <Dialog title="An example dialog" onClose={() => setOpen(null)}>{inside}</Dialog>}
      {open === 'sheet' && <Sheet title="An example sheet" over="Offhand" start={<Sprite icon={0} name="" size={64} bare />} onClose={() => setOpen(null)}>{inside}</Sheet>}
    </div>
  );
}

import {useMemo, useState} from 'react';
import type {CommandGroup} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {useBuild} from '../../state/build';
import {Beside} from '../../ui/Beside';
import {Button} from '../../ui/Button';
import {ByHand} from '../../ui/ByHand';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {Icon} from '../../ui/Icon';
import {num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {Segmented} from '../../ui/Segmented';
import {Select} from '../../ui/Select';
import {useAccent} from '../../ui/tint';
import {useAddress} from '../../ui/useAddress';
import {useNarrow} from '../../ui/useNarrow';
import {useTitle} from '../../ui/useTitle';
import css from './Commands.module.css';
import {fromBuild, sift} from './commands';
import {Coded} from './Coded';
import {useSheet} from './useSheet';

/** In place of the address of a ready build: the open build. */
const MINE = 'mine', FIRST = 6;
const idOf = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');
const size = (groups: CommandGroup[]) => groups.reduce((sum, g) => sum + g.commands.length, 0);

/** Commands for testing: all of them, or those that set up one build. The address holds the search, the section and the build. */
export function Commands() {
  useTitle('Commands');
  const {params, text, type, set, clear} = useAddress(), narrow = useNarrow();
  const {list: commands, error, retry} = useList(lists.commands), {list: builds, error: noBuilds, retry: buildsAgain} = useList(lists.builds), {list: classes, error: noClasses, retry: classesAgain} = useList(lists.classes);
  const {build: kept, trial, loading} = useBuild(), own = trial?.build ?? kept;
  const [copied, setCopied] = useState(''), [byHand, setByHand] = useState(''), [open, setOpen] = useState<string[]>([]);

  const asked = params.get('build'), ready = asked ? builds?.find(b => b.slug === asked) : undefined, mine = useSheet(asked === MINE ? own : null), sheet = ready ?? mine.sheet;
  useAccent(classes?.find(c => c.id === sheet?.classes[0])?.color);
  const written = useMemo(() => sheet && commands && classes && fromBuild(sheet, classes, commands.skills), [sheet, commands, classes]);

  const all = asked ? written?.groups ?? [] : commands?.groups ?? [], total = size(all), avoid = asked ? undefined : commands?.avoid;
  const chosen = params.get('group'), group = all.some(g => idOf(g.title) === chosen) || avoid && idOf(avoid.title) === chosen ? chosen : null, query = text.trim();
  const shown = sift(all.filter(g => !group || idOf(g.title) === group), text), avoided = avoid && (!group || idOf(avoid.title) === group) ? avoid.items.filter(item => sift([{title: avoid.title, text: '', commands: [{command: '', text: item}]}], text).length) : [];
  const failed = error || noBuilds || noClasses || (asked === MINE && mine.error);
  const waiting = !commands || (asked && !written && (asked === MINE ? loading || !!own : !builds || !classes)), unknown = asked && !waiting && !sheet;

  async function copy(what: string, key = what) {
    const hand = await navigator.clipboard.writeText(what).then(() => false, () => true);
    if (hand) setByHand(what);
    setCopied(hand ? '' : key);
  }
  const pick = (build: string) => { setOpen([]); setCopied(''); set({build, group: ''}); };
  const options = [
    ...(unknown ? [{value: asked, name: 'Pick a build'}] : []),
    ...(own ? [{value: MINE, name: `${own.name || 'No name'} (your open build)`}] : []),
    ...(builds ?? []).map(b => ({value: b.slug, name: b.name})),
  ];
  const missing = written?.missing ?? [];
  return (
    <div className={css.page}>
      <div className={css.top}>
        <div><h1 className="wide">Commands</h1><p>Skip the grind and test a build in your own world.</p></div>
        <Segmented label="Which commands" value={asked ? 'build' : 'all'} onChange={value => pick(value === 'all' ? '' : own ? MINE : builds?.[0]?.slug ?? 'execution-chain')} options={[{value: 'all', name: 'All commands'}, {value: 'build', name: 'From a build'}]} />
      </div>
      {failed && <Failed error={failed} retry={() => { if (error) retry(); if (noBuilds) buildsAgain(); if (noClasses) classesAgain(); if (mine.error) mine.retry(); }} />}
      <Beside label="Section" search={<Field search label="Search commands" placeholder="Search commands" value={text} onChange={type} />} list={[
        {name: 'All', count: total, on: !group, onClick: () => set({group: ''})},
        ...all.map(g => ({name: g.title, count: g.commands.length, on: group === idOf(g.title), onClick: () => set({group: idOf(g.title)})})),
        ...(avoid ? [{name: avoid.title, count: avoid.items.length, warn: true, on: group === idOf(avoid.title), onClick: () => set({group: idOf(avoid.title)})}] : []),
      ]}>
        {asked && (
          <div className={css.build}>
            <Select named label="Build" value={asked} onChange={pick} options={options} />
            <p>Chat takes one command at a time. Copy all is for a datapack function file, so it leaves out the slashes.</p>
            {total > 0 && <Button kind="main" onClick={() => void copy(all.flatMap(g => g.commands.map(c => c.command.slice(1))).join('\n'), 'all')}>{copied === 'all' ? 'Copied' : `Copy all ${num(total)}`}</Button>}
          </div>
        )}
        {missing.length > 0 && <p className={css.missing}>No commands for {missing.length < 2 ? missing : `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}`}: the pack marks {missing.length > 1 ? 'them' : 'it'} as preview, so the skill IDs are not listed.</p>}
        <p role="status" className="sr">{copied === 'all' ? `${num(total)} commands are copied.` : copied ? `${copied} is copied.` : query && !waiting ? `${num(size(shown))} commands fit` : ''}</p>
        {waiting ? !failed && <p className={css.quiet}>Loading the commands</p>
          : unknown ? <Empty text={asked === MINE ? 'You have no build open.' : 'There is no build at this address.'}><Button to="/builds">See all builds</Button></Empty>
            : !shown.length && !avoided.length ? <Empty text="No command fits that."><Button onClick={() => clear(['build'])}>Clear the search</Button></Empty> : <>
              {shown.map((g, n) => {
                const short = !query && !group && !open.includes(g.title) && (narrow || asked) && g.commands.length > FIRST;
                return <Group key={`${g.title} ${n}`} group={g} short={!!short} searched={!!query} copied={copied} onCopy={copy} onOpen={() => setOpen([...open, g.title])} />;
              })}
              {avoid && avoided.length > 0 && (
                <div className={css.avoid}>
                  <Panel title={avoid.title} aside={<Icon name="warning" size={20} />}>
                    <p className={css.about}>{avoid.text}</p>
                    <ul className={css.rows}>{avoided.map(item => <li key={item}><p><Coded text={item} /></p></li>)}</ul>
                  </Panel>
                </div>
              )}
            </>}
        {commands && <div className={css.end}>{commands.intro.map(line => <p key={line}>{line}</p>)}</div>}
      </Beside>
      {byHand && <ByHand text={byHand} onClose={() => setByHand('')} />}
    </div>
  );
}

type GroupProps = {group: CommandGroup; /** Only the first commands, with a button for the others. */ short: boolean; searched: boolean; copied: string; onCopy: (command: string) => void; onOpen: () => void};
function Group({group: {title, text, commands, steps, note, table}, short, searched, copied, onCopy, onOpen}: GroupProps) {
  return (
    <Panel title={title}>
      <p className={css.about}><Coded text={text} /></p>
      {steps && <ol className={css.steps}>{steps.map(step => <li key={step}><Coded text={step} /></li>)}</ol>}
      {note && <p className={css.note}><Coded text={note} /></p>}
      <div className={css.rows}>
        {(short ? commands.slice(0, FIRST) : commands).map(({command, text, careful}, n) => (
          <div key={n} className={css.row}>
            <div><code>{command}</code> <p>{careful && <><b>Careful:</b> </>}<Coded text={text} /></p></div>
            <Button kind="quiet" onClick={() => onCopy(command)}>{copied === command ? 'Copied' : 'Copy'}<span className="sr"> {command}</span></Button>
          </div>
        ))}
      </div>
      {short && <button type="button" className={css.more} onClick={onOpen}>Show all {num(commands.length)}</button>}
      {table && (
        <details key={String(searched)} open={searched} className={css.table}>
          <summary>{table.title}</summary>
          <p className={css.about}><Coded text={table.text} /></p>
          <div className={css.scroll} tabIndex={0} role="group" aria-label={table.title}>
            <table><thead><tr>{table.head.map(h => <th key={h} scope="col"><Coded text={h} /></th>)}</tr></thead><tbody>{table.rows.map(row => <tr key={row[0]}>{row.map((cell, n) => <td key={n}><Coded text={cell} /></td>)}</tr>)}</tbody></table>
          </div>
        </details>
      )}
    </Panel>
  );
}

import {useEffect, useRef, useState, type ChangeEvent} from 'react';
import type {ClassCard} from '../../data/load';
import {classLine} from '../../data/names';
import {lists, useList} from '../../data/useList';
import type {Summary} from '../../engine/types';
import {backup, copySaved, openSaved, removeSaved, renameSaved, restore, savedBuilds, savedNames, useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {ClassArt} from '../../ui/ClassArt';
import {Empty} from '../../ui/Empty';
import {num} from '../../ui/number';
import {Panel} from '../../ui/Panel';
import {tint} from '../../ui/tint';
import {useTitle} from '../../ui/useTitle';
import css from './MyBuilds.module.css';

type Saved = {id: string; name: string; classes: string[]};
const words = (error: unknown) => error instanceof Error ? error.message : String(error);
const some = (n: number, what: string) => n ? [`${num(n)} build${n === 1 ? '' : 's'} ${what}`] : [];

/** All saved builds: open, rename, copy and delete them, and keep them safe in a file. */
export function MyBuilds() {
  useTitle('Your builds');
  const {list: classes = []} = useList(lists.classes), {build: open} = useBuild(), opening = useOpen();
  // The names are here at once. The damage follows when the engine has worked it out.
  const [builds, setBuilds] = useState<Saved[]>(savedNames), [known, setKnown] = useState<Record<string, Summary>>({}), [damaged, setDamaged] = useState<string | null>(null);
  const [said, setSaid] = useState(''), [wrong, setWrong] = useState(''), [asking, setAsking] = useState(''), page = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null), newest = useRef(0);

  async function refresh() {
    const mine = ++newest.current;
    setBuilds(savedNames());
    const found = await savedBuilds();
    if (mine !== newest.current) return;
    setDamaged(found.message);
    setKnown(Object.fromEntries(found.builds.map(b => [b.id, b])));
    setBuilds(savedNames());
  }
  useEffect(() => {
    void refresh();
    // Another tab may save builds too.
    const changed = () => void refresh();
    addEventListener('storage', changed);
    return () => { newest.current++; removeEventListener('storage', changed); };
  }, []);
  // A press anywhere else calls the deleting off. Safari does not move the focus to a button that is pressed.
  useEffect(() => {
    if (!asking) return;
    const press = (event: PointerEvent) => { if (!(event.target as Element).closest?.('[data-asking]')) setAsking(''); };
    document.addEventListener('pointerdown', press);
    return () => document.removeEventListener('pointerdown', press);
  }, [asking]);

  /** Does something with the saved builds and says how it went. */
  async function run(what: () => string | Promise<string>) {
    setSaid('');
    setWrong('');
    try {
      setSaid(await what());
    } catch (error) {
      setWrong(words(error));
    }
    void refresh();
  }
  function remove({id, name}: Saved) {
    if (asking !== id) return setAsking(id);
    setAsking('');
    void run(() => { removeSaved(id); return `“${name || 'No name'}” is deleted.`; });
    page.current!.focus({preventScroll: true});
  }
  function download() {
    void run(() => {
      const now = new Date(), day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-'), url = URL.createObjectURL(new Blob([backup()], {type: 'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = `superior-builds-${day}.json`;
      link.click();
      // Some browsers read the file only after this.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      return 'The backup is in your downloads.';
    });
  }
  function load(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    if (!chosen) return;
    void run(async () => {
      const {added, known, skipped} = await restore(await chosen.text()), parts = [...some(added, 'added'), ...some(known, 'you already had'), ...some(skipped, 'could not be read')];
      return parts.length ? `${parts.join(', ')}.` : 'That backup has no builds in it.';
    });
    // The same file can be chosen again.
    event.target.value = '';
  }

  return (
    <div ref={page} tabIndex={-1} className={css.page}>
      <div className={css.top}><h1 className="wide">Your builds</h1><p>Every build you change is saved here, in this browser only.</p></div>
      {[damaged, opening.error].map((text, n) => text && <p key={n} role="alert" className={css.wrong}>{text}</p>)}
      {builds.length ? (
        <ul aria-label="Saved builds" className={css.list}>
          {builds.map(b => (
            <One key={b.id} build={b} known={known[b.id]} classes={classes} open={b.id === open?.id} busy={opening.busy} asking={asking === b.id}
              onOpen={() => void opening.run(() => b.id === open?.id ? undefined : openSaved(b.id), () => {}, '/build/review')} onRename={name => void run(() => { renameSaved(b.id, name); return ''; })}
              onCopy={() => void run(() => { copySaved(b.id); return `“${b.name || 'No name'}” is copied.`; })} onRemove={() => remove(b)} onStay={() => setAsking(now => now === b.id ? '' : now)} />
          ))}
        </ul>
      ) : <div className={css.none}><Empty text="No saved builds yet. A build is saved with your first change to it."><div className={css.ways}><Button kind="main" to="/build/start">Start a build</Button><Button to="/build/start/import">Import a build</Button></div></Empty></div>}
      {/* Below the list, so that no message moves the builds away under the pointer. */}
      {wrong && <p role="alert" className={css.wrong}>{wrong}</p>}
      <p role="status" className={css.said}>{said}</p>
      <Panel title="Backups">
        <div className={css.backup}>
          <p>A backup is one file with all your builds. Make one now and then: clearing the browser’s data deletes them, and Safari may do so after a week without a visit.</p>
          <p>Loading a backup only adds builds. It never replaces one. It also reads builds.json from the desktop app.</p>
          <div className={css.ways}>
            <Button disabled={!builds.length} onClick={download}>Download a backup</Button>
            <Button onClick={() => file.current!.click()}>Load a backup</Button>
            <input ref={file} type="file" hidden aria-label="Backup file" accept=".json,application/json" onChange={load} />
          </div>
        </div>
      </Panel>
    </div>
  );
}

type OneProps = {
  build: Saved; /** Missing until the engine has worked it out. */ known?: Summary; classes: ClassCard[]; /** Whether the Builder has it. */ open: boolean; busy: boolean; /** Whether the next press deletes it. */ asking: boolean;
  onOpen: () => void; onRename: (name: string) => void; onCopy: () => void; onRemove: () => void; /** The player went elsewhere without the second press. */ onStay: () => void;
};
function One({build: {name, classes: ids}, known, classes, open, busy, asking, onOpen, onRename, onCopy, onRemove, onStay}: OneProps) {
  const [text, setText] = useState<string | null>(null), row = useRef<HTMLLIElement>(null), editing = useRef(false), main = classes.find(c => c.id === ids[0]), called = name || 'No name';
  function done(save: boolean, back = true) {
    // Taking the field away also makes it lose the focus, which must not save what Escape threw away.
    if (!editing.current) return;
    editing.current = false;
    const next = text?.trim();
    setText(null);
    if (save && next && next !== name) onRename(next);
    if (back) setTimeout(() => row.current?.querySelector<HTMLElement>('[data-rename]')?.focus());
  }
  const summary = known && !known.damaged ? known : undefined;
  return (
    <li ref={row} className={css.one} {...tint(main?.color)}>
      <span className={css.art}><ClassArt icons={main?.icons ?? []} line={false} /></span>
      <div className={css.text}>
        <h2 className={text === null ? undefined : 'sr'}>{called}</h2>
        {text !== null && <input aria-label="Build name" maxLength={80} autoFocus value={text} onFocus={event => event.target.select()} onChange={event => setText(event.target.value)} onBlur={() => done(true, false)}
          onKeyDown={event => { if (event.key === 'Enter') done(true); else if (event.key === 'Escape') done(false); }} />}
        <p>{open && <b>Open now</b>} {classLine(ids, classes)}{summary?.dps != null && `, against ${summary.target}`}</p>
        {summary?.failed && <p className={css.failed}>The damage of this build could not be worked out.</p>}
      </div>
      <p className={css.dps}><b className="wide">{!summary ? '\u00a0' : summary.dps === null ? '?' : num(summary.dps)}</b> <span>DPS</span></p>
      <div className={css.do}>
        <button type="button" className={css.open} disabled={busy} onClick={onOpen}>Open<span className="sr"> {called}</span></button>
        <button type="button" data-rename="" onClick={() => { editing.current = true; setText(name); }}>Rename<span className="sr"> {called}</span></button>
        <button type="button" onClick={onCopy}>Copy<span className="sr"> {called}</span></button>
        <button type="button" className={asking ? css.sure : undefined} data-asking={asking || undefined} aria-label={asking ? `Delete for good? ${called}` : `Delete ${called}`} onBlur={onStay} onClick={onRemove}>{asking ? 'Delete for good?' : 'Delete'}</button>
      </div>
    </li>
  );
}

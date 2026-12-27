import {useEffect, useState} from 'react';
import {exportBuild} from '../../engine/client';
import type {Build} from '../../engine/types';
import {useBuild} from '../../state/build';
import {Button} from '../../ui/Button';
import {Dialog} from '../../ui/Dialog';
import {Failed} from '../../ui/Failed';
import {Panel} from '../../ui/Panel';
import css from './ReviewStep.module.css';

/** `build` is written as the player sees it, with what is on trial. */
export function ShareBuild({build}: {build: Build}) {
  const {saved, saveNow, notSaved} = useBuild(), [out, setOut] = useState<{of: Build; code: string; parts: string[]} | null>(null), [error, setError] = useState(''), [again, setAgain] = useState(0);
  /** What was copied last. For Discord, `next` is the message to copy now. `hand` means that the browser left the copying to the player. */
  const [done, setDone] = useState<{of: Build; what: 'link' | 'code' | 'discord'; next: number; hand: boolean} | null>(null), [byHand, setByHand] = useState('');
  // Written before the player asks, since browsers allow copying only right after a press.
  useEffect(() => {
    let newest = true;
    setError('');
    exportBuild(build).then(made => newest && setOut({...made, of: build}), failure => newest && setError(failure instanceof Error ? failure.message : String(failure)));
    return () => { newest = false; };
  }, [build, again]);

  const ready = out?.of === build ? out : null, last = done?.of === build ? done : null, parts = ready?.parts ?? [], next = last?.what === 'discord' ? last.next : 0;
  async function copy(what: 'link' | 'code' | 'discord') {
    if (!ready) return;
    const text = what === 'link' ? `${location.origin}/shared#${ready.code}` : what === 'code' ? ready.code : parts[next]!;
    const hand = await navigator.clipboard.writeText(text).then(() => false, () => true);
    if (hand) setByHand(text);
    setDone({of: build, what, next: what === 'discord' ? (next + 1) % parts.length : 0, hand});
  }
  const at = next || parts.length, more = next > 0;
  const said = !last || last.hand || last.what === 'link' ? '' : last.what === 'code' ? 'The build code is copied.'
    : parts.length === 1 ? 'The message is copied. Paste it in Discord.' : `Message ${at} of ${parts.length} is copied. Paste it in Discord${more ? ', then copy the next one' : ''}.`;
  return (
    <Panel tight title="Share this build">
      <div className={css.share}>
        <p>The build page is read only. Friends can copy it and make their own.</p>
        {error && <Failed error={error} retry={() => setAgain(again + 1)} />}
        <Button kind="main" wide aria-disabled={!ready} onClick={() => void copy('link')}>{last?.what === 'link' && !last.hand ? 'Link copied' : 'Copy build page link'}</Button>
        <Button wide aria-disabled={!ready} onClick={() => void copy('discord')}>{more ? `Copy message ${next + 1} of ${parts.length}` : 'Copy for Discord'}</Button>
        <Button wide aria-disabled={saved} onClick={() => { if (!saved) saveNow(); }}>{saved ? 'Saved in this browser' : 'Save build'}</Button>
        <p role="status">{said}</p>
        {notSaved && <p>{notSaved}</p>}
        <button type="button" className={css.code} aria-disabled={!ready} onClick={() => void copy('code')}>Copy only the build code</button>
      </div>
      {byHand && (
        <Dialog title="Copy this yourself" onClose={() => setByHand('')}>
          <div className={css.by}><p>This browser does not let the page copy. Select the text and copy it.</p><textarea aria-label="Text to copy" readOnly rows={8} value={byHand} onFocus={event => event.target.select()} /></div>
        </Dialog>
      )}
    </Panel>
  );
}

import {useEffect, useState} from 'react';
import {exportBuild} from '../../engine/client';
import type {Build} from '../../engine/types';
import {Dialog} from '../../ui/Dialog';
import css from './useShare.module.css';

export type Copy = 'link' | 'code' | 'discord';

/** Copies a build as a link, a code or messages for Discord. `address` is its own page, if it has one. */
export function useShare(build: Build | null, address?: string) {
  const [out, setOut] = useState<{of: Build; code: string; parts: string[]} | null>(null), [error, setError] = useState(''), [again, setAgain] = useState(0);
  /** What was copied last. For Discord, `next` is the message to copy now. `hand` means that the browser left the copying to the player. */
  const [done, setDone] = useState<{of: Build | null; what: Copy; next: number; hand: boolean} | null>(null), [byHand, setByHand] = useState('');
  // Written before the player asks, since browsers allow copying only right after a press.
  useEffect(() => {
    let newest = true;
    setError('');
    if (build) exportBuild(build).then(made => newest && setOut({...made, of: build}), failure => newest && setError(failure instanceof Error ? failure.message : String(failure)));
    return () => { newest = false; };
  }, [build, again]);

  const ready = build && out?.of === build ? out : null, last = done && (done.of === build || address && done.what === 'link') ? done : null, parts = ready?.parts ?? [], next = last?.what === 'discord' ? last.next : 0;
  async function copy(what: Copy) {
    const text = what === 'link' && address ? `${location.origin}${address}` : !ready ? undefined : what === 'link' ? `${location.origin}/shared#${ready.code}` : what === 'code' ? ready.code : parts[next];
    if (text === undefined) return;
    const hand = await navigator.clipboard.writeText(text).then(() => false, () => true);
    if (hand) setByHand(text);
    setDone({of: build, what, next: what === 'discord' ? (next + 1) % parts.length : 0, hand});
  }
  const at = next || parts.length, more = next > 0;
  return {
    ready: !!ready, copy, error, retry: () => setAgain(again + 1),
    /** Whether the link was the last thing copied. */
    linked: last?.what === 'link' && !last.hand,
    discord: more ? `Copy message ${next + 1} of ${parts.length}` : 'Copy for Discord',
    /** What happened, for the player to read. The button of the link says it by itself. */
    said: !last || last.hand || last.what === 'link' ? '' : last.what === 'code' ? 'The build code is copied.'
      : parts.length === 1 ? 'The message is copied. Paste it in Discord.' : `Message ${at} of ${parts.length} is copied. Paste it in Discord${more ? ', then copy the next one' : ''}.`,
    byHand: byHand && (
      <Dialog title="Copy this yourself" onClose={() => setByHand('')}>
        <div className={css.by}><p>This browser does not let the page copy. Select the text and copy it.</p><textarea aria-label="Text to copy" readOnly rows={8} value={byHand} onFocus={event => event.target.select()} /></div>
      </Dialog>
    ),
  };
}

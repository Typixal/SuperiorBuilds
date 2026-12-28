import {useEffect, useRef, useState} from 'react';
import {exportBuild} from '../../engine/client';
import type {Build} from '../../engine/types';
import {Button} from '../../ui/Button';
import {Dialog} from '../../ui/Dialog';
import {Failed} from '../../ui/Failed';
import css from './More.module.css';

/** The messages for Discord, to read before copying them. */
export function DiscordText({build, onClose}: {build: Build; onClose: () => void}) {
  const [parts, setParts] = useState<string[]>([]), [error, setError] = useState(''), [again, setAgain] = useState(0), [done, setDone] = useState<{n: number; hand: boolean} | null>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let here = true;
    setError('');
    exportBuild(build).then(made => here && setParts(made.parts), failure => here && setError(failure instanceof Error ? failure.message : String(failure)));
    return () => { here = false; };
  }, [build, again]);
  async function copy(n: number) {
    const hand = await navigator.clipboard.writeText(parts[n]!).then(() => false, () => true);
    setDone({n, hand});
    if (hand) box.current?.querySelectorAll('textarea')[n]?.select();
  }
  return (
    <Dialog title="The text for Discord" onClose={onClose}>
      <div ref={box} className={css.messages}>
        <p>{parts.length > 1 ? `Discord takes 2,000 characters in one message, so this is ${parts.length} messages. Paste them one after the other.` : 'Paste it in Discord as it is.'}</p>
        {error && <Failed error={error} retry={() => setAgain(again + 1)} />}
        {parts.map((text, n) => (
          <div key={n}>
            <textarea aria-label={`Message ${n + 1} of ${parts.length}`} readOnly rows={9} value={text} />
            <Button kind="quiet" onClick={() => void copy(n)}>{done?.n === n && !done.hand ? 'Copied' : parts.length > 1 ? `Copy message ${n + 1}` : 'Copy the message'}</Button>
            {done?.n === n && done.hand && <p role="status">This browser does not let the page copy. The text is selected, so copy it yourself.</p>}
          </div>
        ))}
      </div>
    </Dialog>
  );
}

import css from './ByHand.module.css';
import {Dialog} from './Dialog';

/** For a browser that does not let the page copy: the text, for the player to copy. */
export function ByHand({text, onClose}: {text: string; onClose: () => void}) {
  return (
    <Dialog title="Copy this yourself" onClose={onClose}>
      <div className={css.by}><p>This browser does not let the page copy. Select the text and copy it.</p><textarea aria-label="Text to copy" readOnly rows={8} value={text} onFocus={event => event.target.select()} /></div>
    </Dialog>
  );
}

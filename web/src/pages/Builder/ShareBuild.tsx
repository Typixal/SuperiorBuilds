import type {Build} from '../../engine/types';
import {useBuild} from '../../state/build';
import {Button} from '../../ui/Button';
import {Failed} from '../../ui/Failed';
import {Panel} from '../../ui/Panel';
import css from './ReviewStep.module.css';
import {useShare} from './useShare';

/** `build` is written as the player sees it, with what is on trial. */
export function ShareBuild({build}: {build: Build}) {
  const {saved, saveNow, notSaved} = useBuild(), {ready, copy, error, retry, linked, discord, said, byHand} = useShare(build);
  return (
    <Panel tight title="Share this build">
      <div className={css.share}>
        <p>The build page is read only. Friends can copy it and make their own.</p>
        {error && <Failed error={error} retry={retry} />}
        <Button kind="main" wide aria-disabled={!ready} onClick={() => void copy('link')}>{linked ? 'Link copied' : 'Copy build page link'}</Button>
        <Button wide aria-disabled={!ready} onClick={() => void copy('discord')}>{discord}</Button>
        <Button wide aria-disabled={saved} onClick={() => { if (!saved) saveNow(); }}>{saved ? 'Saved in this browser' : 'Save build'}</Button>
        <p role="status">{said}</p>
        {notSaved && <p>{notSaved}</p>}
        <button type="button" className={css.code} aria-disabled={!ready} onClick={() => void copy('code')}>Copy only the build code</button>
      </div>
      {byHand}
    </Panel>
  );
}

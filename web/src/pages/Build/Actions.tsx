import {Link} from 'react-router';
import type {Build} from '../../engine/types';
import {useBuild} from '../../state/build';
import {useOpen} from '../../state/useOpen';
import {Button} from '../../ui/Button';
import {Failed} from '../../ui/Failed';
import {useShare} from '../Builder/useShare';
import css from './Build.module.css';

type Props = {
  /** What to copy. Null while it is not there yet. */
  build: Build | null;
  get: () => Build | Promise<Build>;
  /** The name of the main button, and the step it leads to. */
  open: string;
  to: string;
  /** Its own page, if it has one. */
  address?: string;
  commands?: string;
};

export function Actions({build, get, open: name, to, address, commands}: Props) {
  const {open} = useBuild(), opening = useOpen(), share = useShare(build, address);
  return (
    <>
      {opening.error && <p role="alert" className={css.error}>{opening.error}</p>}
      {share.error && <Failed error={share.error} retry={share.retry} />}
      <Button kind="main" wide disabled={opening.busy} onClick={() => void opening.run(get, b => open({...b, id: ''}), to)}>{name}</Button>
      <div className={css.copy}>
        <Button wide aria-disabled={!address && !share.ready} onClick={() => void share.copy('link')}>{share.linked ? 'Link copied' : 'Copy link'}</Button>
        <Button wide aria-disabled={!share.ready} onClick={() => void share.copy('discord')}>{share.discord}</Button>
      </div>
      <p role="status" className={css.said}>{share.said}</p>
      {commands && <Link to={commands} className={css.commands}>Get the commands to test it</Link>}
      {share.byHand}
    </>
  );
}

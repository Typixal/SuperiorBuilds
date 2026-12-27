import {useEffect, useState} from 'react';
import {useParams} from 'react-router';
import type {ReadyBuild} from '../../data/load';
import {lists, useList} from '../../data/useList';
import {readyBuild} from '../../engine/client';
import type {Build as Whole} from '../../engine/types';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Panel} from '../../ui/Panel';
import {useTitle} from '../../ui/useTitle';
import {KINDS} from '../Builds/filters';
import {GuideNote} from '../Builds/GuideNote';
import {Actions} from './Actions';
import css from './Build.module.css';
import {BuildPage} from './BuildPage';

/** A ready build. */
export function Build() {
  const {slug} = useParams(), {list: builds, error, retry} = useList(lists.builds), {list: classes, error: noClasses, retry: again} = useList(lists.classes), build = builds?.find(b => b.slug === slug);
  if (error || noClasses) return <Bare title="Build"><Failed error={(error || noClasses)!} retry={() => { if (error) retry(); if (noClasses) again(); }} /></Bare>;
  if (!builds || !classes) return <Bare title="Build"><p role="status" className={css.quiet}>Loading the build</p></Bare>;
  if (!build) return <Bare title="Build not found"><Empty text="There is no ready build at this address."><Button to="/builds">See all builds</Button></Empty></Bare>;
  return (
    <BuildPage key={build.slug} over={KINDS[build.kind][1]} name={build.name} sheet={build} classes={classes} about={{title: 'Why it works', lines: build.why}}
      note={build.guide && <GuideNote />} notes={build.notes && <Panel title="About this build"><Notes text={build.notes} /></Panel>}>
      <Ready build={build} />
    </BuildPage>
  );
}

/** What the engine writes about a guide build: sentences, then lines that begin with "- ". */
function Notes({text}: {text: string}) {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean), points = lines.filter(line => line.startsWith('- '));
  return <div className={css.notes}>{lines.filter(line => !points.includes(line)).map(line => <p key={line}>{line}</p>)}{points.length > 0 && <ul>{points.map(line => <li key={line}>{line.slice(2)}</li>)}</ul>}</div>;
}

/** The page before there is a build to show, or without one. */
export function Bare({title, children}: {title: string; children: React.ReactNode}) {
  useTitle(title);
  return <div className={css.bare}><h1 className="wide">{title}</h1>{children}</div>;
}

/** The engine puts the class behind the name of the build. */
const whole = async (build: ReadyBuild): Promise<Whole> => ({...await readyBuild(build.n), name: build.name});

function Ready({build}: {build: ReadyBuild}) {
  // Asked for at once, so that copying works right after the press. If this fails, opening the build says why.
  const [found, setFound] = useState<Whole | null>(null), address = `/builds/${build.slug}`;
  useEffect(() => {
    let here = true;
    whole(build).then(b => here && setFound(b), () => {});
    return () => { here = false; };
  }, [build]);
  return <Actions build={found} get={() => whole(build)} open="Open in the Builder" to="/build/gear" address={address} commands={`/commands?build=${build.slug}`} />;
}

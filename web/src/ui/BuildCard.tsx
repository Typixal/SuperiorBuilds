import type {ClassCard, ReadyBuild} from '../data/load';
import {classLine, firstSentence} from '../data/names';
import css from './BuildCard.module.css';
import {Card} from './Card';
import {ClassArt} from './ClassArt';
import {num} from './number';

/** A ready build: its main class in pictures, its damage, and why it works. */
export function BuildCard({build, classes}: {build: ReadyBuild; classes: ClassCard[]}) {
  const main = classes.find(c => c.id === build.classes[0]);
  return (
    <Card to={`/builds/${build.slug}`} color={main?.color} top={<ClassArt icons={main?.icons ?? []} />}>
      <span className={css.head}><b>{build.name}</b><b>{num(build.dps)}<span className="sr"> DPS</span></b></span>
      <span className={css.who}>{classLine(build.classes, classes)}</span>
      <span className={css.why}>{firstSentence(build.why[0])}</span>
    </Card>
  );
}

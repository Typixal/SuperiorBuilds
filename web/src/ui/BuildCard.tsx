import type {ClassCard, ReadyBuild} from '../data/load';
import {classLine, firstSentence} from '../data/names';
import css from './BuildCard.module.css';
import {Card} from './Card';
import {ClassArt} from './ClassArt';
import {num} from './number';

/** A ready build: its main class in pictures, its damage, and why it works. With `kind` the card is larger and also says what kind of build it is and what it costs. */
export function BuildCard({build, classes, kind}: {build: ReadyBuild; classes: ClassCard[]; kind?: string}) {
  const main = classes.find(c => c.id === build.classes[0]), {points} = build.cost;
  return (
    <Card to={`/builds/${build.slug}`} color={main?.color} top={<ClassArt icons={main?.icons ?? []} />}>
      <span className={kind ? `${css.head} ${css.large}` : css.head}><b>{build.name}</b><b>{num(build.dps)}<span className={kind ? css.unit : 'sr'}> DPS</span></b></span>
      <span className={css.who}>{classLine(build.classes, classes)}</span>
      <span className={css.why}>{firstSentence(build.why[0])}</span>
      {kind && <span className={css.foot}><span>{kind}</span>{points > 0 && <span>{num(points)} class points</span>}</span>}
    </Card>
  );
}

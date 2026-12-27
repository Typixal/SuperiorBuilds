import css from './Meter.module.css';

type Props = {
  name: string;
  /** From 0 to 5. */
  score: number;
  /** The score before the last change, shown in front of it. */
  was?: number;
  /** Shown in place of the score, such as "Strong". */
  word?: string;
  /** The reason, below the bar. */
  why?: string;
  /** Writes the score in the quiet colour. */
  quiet?: boolean;
  /** Marks where the average is. */
  average?: number;
  /** One more line, below the reason. */
  note?: string;
};

export function Meter({name, score, was, word, why, quiet, average, note}: Props) {
  const written = `${score} of 5`;
  return (
    <div className={css.meter}>
      <div className={css.head}><b>{name}</b><span aria-hidden="true" className={quiet ? css.quiet : undefined}>{was !== undefined && <i>{was} → </i>}{word ?? written}</span></div>
      <div className={css.bars} role="meter" aria-label={name} aria-valuemin={0} aria-valuemax={5} aria-valuenow={score} aria-valuetext={`${word ? `${word}, ` : ''}${written}${was !== undefined ? `, was ${was}` : ''}`}>
        {[0, 1, 2, 3, 4].map(n => (
          <span key={n} className={css.bar}><span data-fill="" style={{width: `${Math.max(0, Math.min(1, score - n)) * 100}%`}} /></span>
        ))}
        {average !== undefined && <span className={css.average} style={{left: `${average * 20}%`}} />}
      </div>
      {why && <p className={css.why}>{why}</p>}
      {note && <p className={css.note}>{note}</p>}
    </div>
  );
}

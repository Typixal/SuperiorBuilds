import {useState} from 'react';
import {useBuild} from '../../state/build';
import {usePrefs} from '../../state/prefs';
import {Icon} from '../../ui/Icon';
import {Modal} from '../../ui/Modal';
import {percent} from '../../ui/number';
import {SplitBar} from '../../ui/SplitBar';
import {useWide} from '../../ui/useNarrow';
import {Damage, TrialLine, Trouble, useDim} from './Damage';
import css from './ResultBar.module.css';
import {ResultsPanel, type Aim} from './ResultsPanel';
import {lifeOf} from './shared';

/** The damage of the open build at the bottom of the Builder. The results in full take its place at the right, or lie over the page where there is no room for that. */
export function ResultBar({slim = false, onOpen}: {/** On phones only the number and Undo. */ slim?: boolean; /** Before the panel takes the place of the bar. */ onOpen?: (aim: Aim) => void}) {
  const {result} = useBuild(), {setPanel} = usePrefs(), wide = useWide(), dim = useDim() ?? '', [over, setOver] = useState<Aim | null>(null);
  const parts = result?.report.parts.toSorted((a, b) => b.share - a.share) ?? [], lead = parts[0], fix = result?.warnings.length ?? 0;
  function show(aim: Aim) {
    if (!wide) return setOver(aim);
    onOpen?.(aim);
    setPanel(true);
  }
  return (
    <section aria-label="Results" className={slim ? `${css.results} ${css.slim}` : css.results}>
      <Trouble />
      <div className={css.bar}>
        <Damage />
        <TrialLine />
        {lead && <div className={`${css.split} ${dim}`}><p><b>{lead.name}</b><span>{percent(lead.share)} of damage</span></p><SplitBar parts={parts} /></div>}
        <div className={`${css.life} ${dim}`}>{lifeOf(result).map(([value, name]) => <span key={name}><b>{value}</b> {name}</span>)}</div>
        <div className={css.end}>
          {fix > 0 && <button type="button" className={css.fix} onClick={() => show('fix')}><Icon name="warning" size={18} />{fix} to fix</button>}
          <button type="button" data-results="" className={css.more} onClick={() => show('top')}><span className={css.long}>Full results</span><span className={css.brief}>Results</span></button>
        </div>
      </div>
      {over && !wide && <Modal label="Results" className={css.over} onClose={() => setOver(null)}><ResultsPanel aim={over} onHide={() => setOver(null)} onGo={() => setOver(null)} /></Modal>}
    </section>
  );
}

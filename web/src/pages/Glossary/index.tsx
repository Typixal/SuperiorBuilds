import {meaningOf} from '../../data/terms';
import {lists, useList} from '../../data/useList';
import {fold} from '../../engine/logic.js';
import {Beside} from '../../ui/Beside';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Field} from '../../ui/Field';
import {num} from '../../ui/number';
import {useAddress} from '../../ui/useAddress';
import {useTitle} from '../../ui/useTitle';
import css from './Glossary.module.css';

const TYPES = [['Effect', 'Effects'], ['Spell', 'Spells'], ['Term', 'Terms']] as const;

/** Every word that the site explains. The address holds the search and the type. */
export function Glossary() {
  useTitle('Glossary');
  const {params, text, type, set, clear} = useAddress(), {list: terms, error, retry} = useList(lists.terms);
  const chosen = TYPES.find(([name]) => name.toLowerCase() === params.get('type'))?.[0], query = fold(text.trim());
  // Terms with that name come first, then those that only speak of it.
  const place = (name: string) => name === query ? 0 : name.startsWith(query) ? 1 : name.includes(query) ? 2 : 3;
  const shown = (terms ?? []).filter(t => (!chosen || t.type === chosen) && query.split(/\s+/).every((word: string) => fold(`${t.name} ${t.text}`).includes(word)));
  const sorted = query ? shown.map(t => ({t, at: place(fold(t.name))})).sort((a, b) => a.at - b.at).map(({t}) => t) : shown;
  return (
    <div className={css.page}>
      <div><h1 className="wide">Glossary</h1><p className={css.about}>Effects, spells and terms that the skills and items of the pack speak of.</p></div>
      {error ? <Failed error={error} retry={retry} /> : !terms ? <p role="status" className={css.about}>Loading the terms</p> : (
        <Beside label="Type" search={<Field search label="Search terms" placeholder="Search terms" value={text} onChange={type} />} list={[
          {name: 'All', count: terms.length, on: !chosen, onClick: () => set({type: ''})},
          ...TYPES.map(([name, many]) => ({name: many, count: terms.filter(t => t.type === name).length, on: chosen === name, onClick: () => set({type: name.toLowerCase()})})),
        ]}>
          <p role="status" className="sr">{query || chosen ? `${num(sorted.length)} ${sorted.length === 1 ? 'term fits' : 'terms fit'}` : ''}</p>
          {sorted.length ? <ul className={css.terms}>{sorted.map(t => <li key={`${t.type} ${t.name}`}><h2>{t.name}</h2> <span>{t.type}</span> <p>{meaningOf(t)}</p></li>)}</ul>
            : <Empty text="No term fits that."><Button onClick={() => clear()}>Clear the search</Button></Empty>}
        </Beside>
      )}
    </div>
  );
}

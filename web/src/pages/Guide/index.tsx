import {Fragment, useEffect, useState, type ReactNode} from 'react';
import {Link, useLocation, useParams} from 'react-router';
import {lists, preload, useList} from '../../data/useList';
import {Beside} from '../../ui/Beside';
import {Button} from '../../ui/Button';
import {Empty} from '../../ui/Empty';
import {Failed} from '../../ui/Failed';
import {Panel} from '../../ui/Panel';
import {useTerms, type Say} from '../../ui/useTerms';
import {useTitle} from '../../ui/useTitle';
import {Bare} from '../Build';
import {Combos} from './Combos';
import {Items, PairOf, Tree} from './Data';
import css from './Guide.module.css';
import {inline, parse, type Block, type Guide as Text} from './markdown';

const TEXTS = import.meta.glob<string>('./texts/*.md', {query: '?raw', import: 'default'});

/** Waits for what a guide draws from the data. Otherwise the page grows after the jump to a section, and shows another one. What fails says so in its place. */
const withData = ({sections}: Text) => {
  const drawn = sections.flatMap(s => s.blocks.flatMap(b => b.kind === 'data' ? [b.name] : []));
  return Promise.allSettled([...(drawn.some(name => name !== 'pair') ? [preload(lists.guides)] : []), ...(drawn.includes('pair') ? [preload(lists.texts), preload(lists.classes)] : [])]);
};

/** One guide, with the others and its sections at the left. */
export function Guide() {
  const {name} = useParams(), {list: pages} = useList(lists.pages);
  if (!pages) return <Bare title="Guides"><p role="status" className={css.quiet}>Loading the guide</p></Bare>;
  const page = pages.find(p => p.name === name);
  if (!page) return <Bare title="Guide not found"><Empty text="There is no guide at this address."><Button to="/guides/how-builds-work">See the guides</Button></Empty></Bare>;
  const list = (text?: Text) => pages.map(p => ({name: p.title, to: `/guides/${p.name}`, on: p === page, parts: text?.sections.map(s => ({name: s.title, to: `#${s.id}`}))}));
  if (page.name === 'combos') return <div className={css.page}><Beside label="Guides" list={list()}><Combos /></Beside></div>;
  return <Written key={page.name} name={page.name} title={page.title} list={list} />;
}

function Written({name, title, list}: {name: string; title: string; list: (text?: Text) => Parameters<typeof Beside>[0]['list']}) {
  const [text, setText] = useState<Text | null>(null), [error, setError] = useState(false), {hash, key} = useLocation();
  // Links to guide builds go away with these builds, so the text waits until it is known which there are.
  const {list: builds, error: noBuilds} = useList(lists.builds), buildOf = (guide: string) => builds?.find(b => b.guide === guide)?.slug, ready = text && (builds || noBuilds) ? text : null;
  useTitle(text?.title ?? title);
  const read = () => { setError(false); TEXTS[`./texts/${name}.md`]!().then(parse).then(async text => { await withData(text); setText(text); }).catch(() => setError(true)); };
  useEffect(read, [name]);
  useEffect(() => { if (ready && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(); }, [!ready, hash, key]);
  return (
    <div className={css.page}>
      <Beside label="Guides" list={list(ready ?? undefined)}>
        <h1 className="wide">{ready?.title ?? title}</h1>
        {error ? <Failed error="This guide could not be loaded. Check your connection and try again." retry={read} /> : !ready ? <p role="status" className={css.quiet}>Loading the guide</p> : <>
          {ready.intro.length > 0 && <Blocks blocks={ready.intro} buildOf={buildOf} />}
          {ready.sections.map(s => <div key={s.id} id={s.id} className={css.section}><Panel title={s.title}><Blocks blocks={s.blocks} buildOf={buildOf} /></Panel></div>)}
        </>}
      </Beside>
    </div>
  );
}

type BuildOf = (guide: string) => string | undefined;

function Blocks({blocks, buildOf}: {blocks: Block[]; buildOf: BuildOf}) {
  const say = useTerms()(), write = (text: string) => written(text, say, buildOf);
  return <div className={css.blocks}>{blocks.map((block, n) => <Fragment key={n}>{drawn(block, write, buildOf)}</Fragment>)}</div>;
}

function drawn(block: Block, write: (text: string) => ReactNode, buildOf: BuildOf): ReactNode {
  switch (block.kind) {
    case 'text': return <p>{write(block.text)}</p>;
    case 'heading': return <h3>{block.text}</h3>;
    case 'warning': return <p className={css.warning}>{write(block.text)}</p>;
    case 'code': return <pre tabIndex={0}>{block.text}</pre>;
    case 'list': return <ul>{block.items.map(item => <li key={item}>{write(item)}</li>)}</ul>;
    case 'steps': return <ol>{block.items.map(item => <li key={item}>{write(item)}</li>)}</ol>;
    case 'data': return block.name === 'items' ? <Items ids={block.of} /> : block.name === 'tree' ? <Tree name={block.of[0]!} /> : <PairOf slug={block.of[0]!} />;
    case 'table': {
      // A column that only links to builds that are hidden goes away.
      const kept = block.head.map((_, n) => n).filter(n => block.rows.some(row => row[n] && !hidden(row[n], buildOf)));
      return (
        <div className={css.scroll} tabIndex={0} role="group" aria-label="Table">
          <table>
            <thead><tr>{kept.map(n => <th key={n} scope="col">{block.head[n]}</th>)}</tr></thead>
            <tbody>{block.rows.map((row, r) => <tr key={r}>{kept.map(n => <td key={n}>{write(row[n] ?? '')}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
  }
}

/** Whether a cell is nothing but a link to a guide build that the settings hide. */
const hidden = (cell: string, buildOf: BuildOf) => { const [, guide] = cell.match(/^\[[^\]]*\]\(guide:([^)]+)\)$/) ?? []; return !!guide && !buildOf(guide); };

function written(text: string, say: Say, buildOf: BuildOf): ReactNode {
  return inline(text).map((part, n) => {
    if (typeof part === 'string') return <Fragment key={n}>{say(part)}</Fragment>;
    switch (part.kind) {
      case 'bold': return <b key={n}>{part.text}</b>;
      case 'italic': return <i key={n}>{part.text}</i>;
      case 'code': return <code key={n}>{part.text}</code>;
      case 'break': return <br key={n} />;
      case 'link': {
        const to = part.to.startsWith('guide:') ? buildOf(part.to.slice(6)) : part.to;
        return to && <Link key={n} to={part.to === to ? to : `/builds/${to}`}>{part.text}</Link>;
      }
    }
  });
}

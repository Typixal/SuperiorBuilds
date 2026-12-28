// The small part of Markdown that the guides are written in.

export type Block =
  | {kind: 'text' | 'heading' | 'code' | 'warning'; text: string}
  | {kind: 'list' | 'steps'; items: string[]}
  | {kind: 'table'; head: string[]; rows: string[][]}
  /** "::items a b": something that is drawn from the data. */
  | {kind: 'data'; name: string; of: string[]};
export type Section = {id: string; title: string; blocks: Block[]};
export type Guide = {title: string; intro: Block[]; sections: Section[]};

const addressOf = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const cells = (line: string) => line.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(cell => cell.trim().replaceAll('\\|', '|'));

function blockOf(lines: string[]): Block {
  const [first = ''] = lines, text = lines.join(' ');
  if (first.startsWith('### ')) return {kind: 'heading', text: first.slice(4)};
  if (first.startsWith('::')) return {kind: 'data', name: first.slice(2).split(' ')[0]!, of: first.split(' ').slice(1)};
  if (first.startsWith('> ')) return {kind: 'warning', text: lines.map(line => line.replace(/^> ?/, '')).join(' ')};
  if (first.startsWith('- ')) return {kind: 'list', items: lines.map(line => line.slice(2))};
  if (/^\d+\. /.test(first)) return {kind: 'steps', items: lines.map(line => line.replace(/^\d+\. /, ''))};
  if (first.startsWith('|')) return {kind: 'table', head: cells(first), rows: lines.slice(2).map(cells)};
  return {kind: 'text', text};
}

export function parse(source: string): Guide {
  const guide: Guide = {title: '', intro: [], sections: []};
  // Code keeps its empty lines, so it is taken out as a whole.
  for (const part of source.replaceAll('\r', '').split(/^(```\n[\s\S]*?\n```)$/m)) {
    const add = (block: Block) => (guide.sections.at(-1)?.blocks ?? guide.intro).push(block);
    if (part.startsWith('```')) {
      add({kind: 'code', text: part.slice(4, -4)});
      continue;
    }
    for (const lines of part.split(/\n\s*\n/).map(block => block.split('\n').filter(line => line.trim())).filter(lines => lines.length)) {
      const [first = ''] = lines;
      if (first.startsWith('# ')) guide.title = first.slice(2);
      else if (first.startsWith('## ')) guide.sections.push({id: addressOf(first.slice(3)), title: first.slice(3), blocks: []});
      else add(blockOf(lines));
    }
  }
  return guide;
}

export type Inline = string | {kind: 'bold' | 'italic' | 'code'; text: string} | {kind: 'link'; text: string; to: string} | {kind: 'break'};

const MARKS = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)|(?<![\w*])\*(\S(?:[^*]*\S)?)\*(?![\w*])|<br>/g;
export function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  let from = 0;
  for (const match of text.matchAll(MARKS)) {
    const [whole, bold, code, link, to, italic] = match;
    if (match.index > from) parts.push(text.slice(from, match.index));
    parts.push(bold ? {kind: 'bold', text: bold} : code ? {kind: 'code', text: code} : link ? {kind: 'link', text: link, to: to!} : italic ? {kind: 'italic', text: italic} : {kind: 'break'});
    from = match.index + whole.length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

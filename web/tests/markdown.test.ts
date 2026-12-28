import {expect, test} from 'vitest';
import {inline, parse} from '../src/pages/Guide/markdown';

test('a guide is a title, an introduction and sections with addresses', () => {
  const {title, intro, sections} = parse('# A guide\n\nFirst line\nof the text.\n\n## What it does to you\n\nText.\n\n### Smaller\n\n- one\n- two\n\n1. first\n2. second\n');
  expect(title).toBe('A guide');
  expect(intro).toEqual([{kind: 'text', text: 'First line of the text.'}]);
  expect(sections).toEqual([{id: 'what-it-does-to-you', title: 'What it does to you', blocks: [
    {kind: 'text', text: 'Text.'}, {kind: 'heading', text: 'Smaller'}, {kind: 'list', items: ['one', 'two']}, {kind: 'steps', items: ['first', 'second']},
  ]}]);
});
test('tables, code, warnings and lists from the data', () => {
  expect(parse('# T\n\n| A | B |\n|---|---|\n| 1 | two\\|2 |\n\n```\nx = 1\n  y\n```\n\n> Take care.\n\n::items a:b c:d\n').intro).toEqual([
    {kind: 'table', head: ['A', 'B'], rows: [['1', 'two|2']]}, {kind: 'code', text: 'x = 1\n  y'}, {kind: 'warning', text: 'Take care.'}, {kind: 'data', name: 'items', of: ['a:b', 'c:d']},
  ]);
});
test('a text has bold, italic, code, links and breaks', () => {
  expect(inline('**Bold** and `code`, *full* [a link](/classes)<br>end')).toEqual([
    {kind: 'bold', text: 'Bold'}, ' and ', {kind: 'code', text: 'code'}, ', ', {kind: 'italic', text: 'full'}, ' ', {kind: 'link', text: 'a link', to: '/classes'}, {kind: 'break'}, 'end',
  ]);
  expect(inline('2 * 3 * 4')).toEqual(['2 * 3 * 4']);
});

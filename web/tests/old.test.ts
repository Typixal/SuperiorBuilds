// The addresses of the old site: each page that tests/kept.json lists has a place on this one.
import {readFileSync} from 'node:fs';
import {matchRoutes} from 'react-router';
import {expect, test, vi} from 'vitest';
import {GUIDES} from '../src/data/guides';
import type {Files} from '../src/data/load';
import {newAddress} from '../src/data/old';
import {KINDS} from '../src/pages/Builds/filters';
import {groupId} from '../src/pages/Commands/commands';
import {parse} from '../src/pages/Guide/markdown';

// The pages ask for these as soon as they are read.
vi.stubGlobal('addEventListener', () => {});
vi.stubGlobal('document', {addEventListener() {}, documentElement: {dataset: {}}});
vi.stubGlobal('matchMedia', () => ({matches: false, addEventListener() {}}));
const {routes} = await import('../src/routes');

const file = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const read = <N extends keyof Files>(name: N): Files[N] => JSON.parse(file(`../public/data/${name}.json`));
const kept: {nav: string[]; builds: [string, string][]; pairs: string[]; counts: Record<string, number>; anchors: Record<string, string[]>} = JSON.parse(file('../../tests/kept.json'));
const asHash = (url: string) => newAddress('/', `#${url}`), asFile = (url: string) => { const {pathname, hash} = new URL(url, 'http://x'); return newAddress(pathname, hash); };

/** What is wrong with an address of this site, or nothing. */
function wrong(to: string | null): string | null {
  if (!to) return 'leads nowhere';
  const {pathname, search, hash} = new URL(to, 'http://x'), matches = matchRoutes(routes, pathname), {name, id} = matches?.at(-1)?.params ?? {}, params = new URLSearchParams(search);
  if (!matches || matches.at(-1)!.route.path === '*') return `${to} is no page`;
  if (id && !read('classes').some(c => c.id === id)) return `${to} is no class`;
  if (name && !GUIDES.some(g => g.name === name)) return `${to} is no guide`;
  if (hash && !parse(file(`../src/pages/Guide/texts/${name}.md`)).sections.some(s => `#${s.id}` === decodeURIComponent(hash))) return `${to} is no section`;
  if (params.has('kind') && !(params.get('kind')! in KINDS)) return `${to} is no kind of build`;
  const {groups, avoid} = read('commands');
  if (params.has('group') && ![...groups, avoid].some(g => groupId(g.title) === params.get('group'))) return `${to} is no group of commands`;
  return null;
}

test('every page of the old menu has a page here, by its link and by its file', () => {
  expect(kept.nav).toHaveLength(19);
  for (const url of kept.nav) {
    expect([url, wrong(asHash(url))]).toEqual([url, null]);
    if (!url.startsWith('/api/')) expect([url, asFile(url)]).toEqual([url, asHash(url)]);
  }
});

test('every section of the old guides has a place here', () => {
  for (const [page, ids] of Object.entries(kept.anchors)) for (const id of ids) {
    const to = asHash(`/pages/${page}.html#${id}`);
    expect([page, id, wrong(to)]).toEqual([page, id, null]);
    // The build guide drew itself, and "list" was only where it did.
    if (page !== 'all-builds') expect([page, id, to]).toEqual([page, id, expect.stringMatching(page === 'commands' ? /\?group=/ : /#/)]);
  }
});

test('the old addresses lead to the nearest page', () => {
  for (const [url, to] of [
    ['/builder', '/build/start'],
    ['/api/builder/combos', '/builds'],
    ['/api/builder/guide/beam-epic', 'guide:beam-epic'],
    ['search:reap%20%26%20sow', '/search?q=reap+%26+sow'],
    ['search:100%', '/search?q=100%25'],
    ['/pages/all-builds.html', '/classes'],
    ['/pages/all-builds.html#builds', '/classes'],
    ['/pages/all-builds.html#builds/kensei', '/classes/kensei'],
    ['/pages/all-builds.html#builds/paladin', '/classes'],
    ['/pages/all-builds.html#pairs', '/builds?kind=pair'],
    ['/pages/all-builds.html#gear', '/database/items'],
    ['/codex/index.html', '/classes'],
    ['/codex/index.html#monk', '/classes/monk'],
    ['/codex/index.html#paladin', '/classes'],
    ['/codex/index.html#combos', '/guides/combos'],
    ['/pages/max-damage.html#beam', '/guides/max-damage#build-1-endless-greater-lightning-beam'],
    ['/pages/max-spell.html', '/guides/max-spell'],
    ['/pages/commands.html#boss', '/commands?group=bosses-and-difficulty'],
    ['/api/table/beams', '/database/beams'],
  ]) expect([url, asHash(url!)]).toEqual([url, to]);
  expect(newAddress('/codex/', '')).toBe('/classes');
});

test('other addresses are left alone', () => {
  for (const [path, hash] of [['/', ''], ['/', '#main'], ['/', '#/nothing/like/this'], ['/', '#%'], ['/shared', '#SB1-abc'], ['/classes/monk', '#combos'], ['/pages/nope.html', ''], ['/codex/classes.json', '']]) expect([path, hash, newAddress(path!, hash!)]).toEqual([path, hash, null]);
});

test('every class build and pair of the old site is a ready build here, except for the hidden class', () => {
  const names = (kind: string) => read('builds').filter(b => b.kind === kind).map(b => kind === 'class' ? `${b.classes[0]} ${b.name}` : b.name).sort();
  expect(names('class')).toEqual(kept.builds.filter(([id]) => id !== 'paladin').map(pair => pair.join(' ')).sort());
  expect(names('pair')).toEqual([...kept.pairs].sort());
});

test('the old lists have as many entries here, or more', () => {
  const search = read('search'), {it, sp, mt, gm, gl, ks, cl} = kept.counts, have = (list: unknown[], least: number) => expect(list.length).toBeGreaterThanOrEqual(least);
  have(search.items, it!);
  have(search.spells, sp!);
  have(search.materials, mt!);
  have(search.gems, gm!);
  have(search.terms, gl!);
  have(search.passives, ks!);
  expect(search.classes).toHaveLength(cl! - 1);
  expect(read('guides').tree).toHaveLength(ks!);
});

test('the small passives that the Builder cannot count are in the guide', () => {
  const nodes = file('../../content/data/passives.txt').split(/\r?\n/).filter(line => /^minor .*(\|Execution\}|executing)/.test(line)), guide = file('../src/pages/Guide/texts/passive-tree.md');
  expect(nodes).toHaveLength(5);
  for (const node of nodes) {
    const [, tree, , text] = node.split(' | '), [, effect, copies] = text!.replace(/\{[^|}]*\|([^}]*)\}/g, '$1').replace(/[^\x20-\x7E♡]/g, '').replace(/ +/g, ' ').match(/^(.*)\. x(\d+)$/)!;
    expect(guide).toContain(`| ${tree![0]!.toUpperCase()}${tree!.slice(1)} | ${effect} | ${copies} |`);
  }
});

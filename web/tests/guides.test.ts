// The guides of the old site, against the new pages: no word may get lost on the way.
import {readdirSync, readFileSync} from 'node:fs';
import vm from 'node:vm';
import {expect, test} from 'vitest';
import {GUIDES} from '../src/data/guides';
import type {Files} from '../src/data/load';
import {parse} from '../src/pages/Guide/markdown';

const file = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const read = <N extends keyof Files>(name: N): Files[N] => JSON.parse(file(`public/data/${name}.json`));
const guide = (name: string) => file(`src/pages/Guide/texts/${name}.md`);
const texts = read('class-texts'), cards = read('classes'), ids = cards.map(c => c.id);

const plain = (text: string) => text.replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
  .replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').replace(/ (?=[.,:;)])/g, '').trim();
const fromMarkdown = (text: string) => plain(text.replace(/<br>/g, '\n').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|`/g, '').replace(/(?<![\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])/g, '$1').replace(/^\s*(#+|-|>|\d+\.) /gm, '').replace(/\\?\|/g, ' '));
const strings = (data: unknown) => { const all: string[] = []; JSON.stringify(data, (_, v) => (typeof v === 'string' && all.push(plain(v)), v)); return all.join('\n'); };
/** The words in the source of a component: what stands between its tags, or in quotes. */
const words = (path: string) => plain(file(path).replace(/\{' '\}/g, ' ').replace(/<\/?(b|i|code|Link|Button)\b[^>]*>/g, ''));
/** What stands between two tags of an old page, without what is only a number or a sign. */
const pieces = (html: string) => [...new Set(html.replace(/<(style|script|button|title)\b[\s\S]*?<\/\1>/g, '').split(/<[^>]+>/).map(plain).map(s => s.replace(/^[.,:;)\s]+|[(\s]+$/g, '')).filter(s => /\p{L}{3}/u.test(s)))];

type Data = {cl: {id: string; tk: string[][]; lp: string[]; st: string[]; wo: string[]; fs: string[]; pr: string[][]; m: string[][][]; cx: string[]}[]; bd: {c: string; why: string; rot: string[]; weak: string; combo: string[][]; sup?: string[][]; ord: string[]; arm: string; alt: string; alts: string[]}[]; as: Record<string, {ids: string[]; why: string}>; pb: object[]; it: unknown[][]; ks: unknown[][]};
/** Runs the script of the old build guide with just enough of a page around it. */
function oldGuide() {
  const page = file('../content/pages/all-builds.html'), [, json] = page.match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/)!, script = page.match(/<script>(\{[\s\S]*?)<\/script>/)![1]!;
  return {data: JSON.parse(json!) as Data, tab(name: string): string {
    const parts: Record<string, {innerHTML: string; textContent: string; setAttribute(): void}> = {}, get = (id: string) => parts[id] ??= {innerHTML: '', textContent: id === 'data' ? json! : '', setAttribute() {}};
    vm.runInNewContext(script, {document: {getElementById: get, addEventListener() {}}, location: {hash: `#${name}`}, addEventListener() {}, scrollTo() {}});
    return parts.m!.innerHTML + (parts.list?.innerHTML ?? '');
  }};
}
const old = oldGuide();
/** What the new site says in another way: the lists are in the database now, a build has a page of its own, and one class is hidden. */
const CHANGED = new Set(['Open in the builder', 'Twin greatsword crusader (not open to everyone)', 'All gear', 'Materials and gems', 'Builds', 'Class pairs', 'Pick a tough or life-stealing class first. are the safest starts by my rating.', 'Every weapon, armor piece, shield, tool and curio found in the installed mods. Modular weapons are built from parts, so see your build for those.',
  "All Iron's Spells schools and add-ons in the pack. Turn on triggered spells to include those that only abilities cast.", 'Theory from the skill text, not tested in play. Totals include 5 points for a second class and filler skills at rank 1.']);
const lost = (from: string[], have: string) => from.filter(piece => !have.includes(piece) && !CHANGED.has(piece));

test('every guide has a text, and every text is a guide', () => {
  expect(readdirSync(new URL('../src/pages/Guide/texts/', import.meta.url)).sort()).toEqual(GUIDES.filter(g => g.name !== 'combos').map(g => `${g.name}.md`).sort());
  for (const {name} of GUIDES.filter(g => g.name !== 'combos')) {
    const {title, sections} = parse(guide(name));
    expect([name, title.length > 3, sections.length > 1]).toEqual([name, true, true]);
    expect(new Set(sections.map(s => s.id)).size).toBe(sections.length);
  }
});

test('links in the guides lead to a page that exists, and pictures to an item', () => {
  const search = read('search'), builds = read('builds'), {items: known} = read('guides');
  const sections = new Map(GUIDES.filter(g => g.name !== 'combos').map(g => [g.name, new Set(parse(guide(g.name)).sections.map(s => s.id))]));
  const wrong = [...sections.keys()].flatMap(name => [...guide(name).matchAll(/\]\(([^)]+)\)/g)].map(m => m[1]!).filter(to => {
    const url = new URL(to, 'http://x'), [, page, key] = url.pathname.split('/'), item = url.searchParams.get('item');
    if (to.startsWith('guide:')) return !builds.some(b => b.guide === to.slice(6));
    if (to.startsWith('#')) return !sections.get(name)!.has(to.slice(1));
    if (page === 'guides') return !GUIDES.some(g => g.name === key) || !!url.hash && !sections.get(key!)?.has(url.hash.slice(1));
    return !(page === 'classes' ? !key || ids.includes(key) : page === 'builds' ? !key || builds.some(b => b.slug === key) : page === 'database' ? !item || search[key as 'items']?.some(row => row[3] === item) : page === 'glossary' || page === 'commands');
  }).map(to => [name, to]));
  expect(wrong).toEqual([]);
  const shown = [...sections.keys()].flatMap(name => [...guide(name).matchAll(/^::items (.+)$/gm)].flatMap(m => m[1]!.split(' ')));
  expect(shown).toHaveLength(22);
  expect(shown.filter(id => !known[id]?.text || !known[id]?.sources.length)).toEqual([]);
});

test('the guides say nothing of the hidden class', () => {
  for (const {name} of GUIDES.filter(g => g.name !== 'combos')) expect([name, guide(name).match(/.*paladin.*/gi)?.filter(line => !/earthen.paladin/i.test(line)) ?? []]).toEqual([name, []]);
});

for (const [name, tab] of [['how-builds-work', 'start'], ['seven-curses', 'curses'], ['passive-tree', 'tree'], ['codex-builds', 'pairs']] as const) test(`${name} keeps every word`, () => {
  const data = name === 'codex-builds' ? texts.pairs : name === 'how-builds-work' ? [] : read('guides');
  // What `Data.tsx` puts together, as the old page wrote it.
  const drawn = new Set(['Bosses:', 'Weapon:', 'Choices:', ...texts.pairs.flatMap(p => p.stages.map(s => `${s.name}, ${s.points} points`)), ...read('guides').tree.flatMap(node => [
    `${node.tree[0]!.toUpperCase()}${node.tree.slice(1)} ${node.keystone ? 'keystone' : 'notable'}, ${node.points} points`, `Conflicts with ${node.conflicts.length < 12 ? node.conflicts.join(', ') : `${node.conflicts.length} other nodes`}`,
  ])]);
  // Some lines of these cards are cut on the old page, and their numbers are written together.
  const from = pieces(old.tab(tab)).filter(piece => !piece.endsWith('…') && !/^[\d.]+ damage/.test(piece) && !drawn.has(piece));
  expect(lost(from, `${fromMarkdown(guide(name))}\n${strings(data)}\n${words('src/pages/Guide/Data.tsx')}`)).toEqual([]);
});

test('the advice on gear, spells, materials and gems is in one guide', () => {
  const {as: sets} = old.data, have = fromMarkdown(guide('gear'));
  const heads = ['gear', 'spells', 'mats'].flatMap(tab => pieces(old.tab(tab).match(/^[\s\S]*?(?=<div class="(row|wrap|grid)")/)![0]));
  expect(lost(heads, have)).toEqual([]);
  expect(lost(Object.values(sets).map(s => plain(s.why)), have)).toEqual([]);
  expect(have).toContain('Values are for Mythic quality.');
});

for (const name of ['max-damage', 'max-spell'] as const) test(`${name} keeps every word`, () => {
  const page = file(`../content/pages/${name}.html`).replace(/<p>(<a href="#\w+">[^<]*<\/a>( · )?)+<\/p>/, '');
  expect(lost(pieces(page), fromMarkdown(guide(name)))).toEqual([]);
});

test('the builds of the class codex keep every word', () => {
  const lines = file('../content/data/codex_builds.md').split('\n').map(line => plain(line.replace(/^(#+( \d+\.)?|-) /, ''))).filter(line => /\p{L}{3}/u.test(line));
  const have = `${fromMarkdown(guide('codex-builds'))}\n${strings(texts.pairs)}`;
  const parts = lines.flatMap(line => /^(Bosses|Weak spot|Weapon|Choices): /.test(line) ? line.replace(/^[^:]+: /, '') : /^(Core|Full), \d+ points:$/.test(line) ? [] : /: .* \+ /.test(line) && !line.endsWith('.') ? line.split(':')[0]! : line);
  expect(lost(parts, have)).toEqual([]);
});

test('every class keeps the texts of the build guide and of the class codex', () => {
  type Codex = {id: string; loop: string[]; pick: string; b: string[]; good: string[]; watch: string[]; first: string[]; tech: string[][]; mk: Record<string, string[]>; us: Record<string, string[]>; ab: {n: string; w?: number}[]};
  const codex = JSON.parse(file('../content/codex/classes.json')) as Codex[], builds = read('builds'), numbers = read('class-numbers');
  for (const id of ids) {
    const own = texts.classes[id]!, c = old.data.cl.find(x => x.id === id)!, b = old.data.bd.find(x => x.c === id)!, x = codex.find(x => x.id === id)!, card = cards.find(x => x.id === id)!;
    const have = [strings(own), strings(card), strings(numbers.classes[id]), strings(builds.find(b => b.slug === card.build))].join('\n');
    const from = [...c.lp, ...c.st, ...c.wo, ...c.fs, ...c.tk.flat(), ...c.pr.filter(([other]) => ids.includes(other!)).map(p => p[1]!), ...c.m.flat(2), c.cx[0]!, c.cx[1]!, b.why, ...b.rot, b.weak, ...b.combo.map(q => q[1]!), ...(b.sup ?? []).filter(([other]) => ids.includes(other!)).map(q => q[1]!), ...b.ord, x.pick, ...x.b];
    expect([id, lost(from.map(plain), have)]).toEqual([id, []]);
    expect([id, own.creates]).toEqual([id, Object.entries(x.mk)]);
    expect([id, own.uses]).toEqual([id, Object.entries(x.us)]);
    expect([id, own.named]).toEqual([id, x.ab.filter(a => a.w).map(a => a.n)]);
    expect([id, own.armor.items, own.otherArmor.items, own.otherWeapons]).toEqual([id, old.data.as[b.arm]!.ids, old.data.as[b.alt]!.ids, b.alts]);
    for (const item of [...own.armor.items, ...own.otherArmor.items, ...own.otherWeapons]) expect([item, texts.items[item]?.name]).toEqual([item, old.data.it.find(row => row[0] === item)![1]]);
  }
});

test('the advice around a class is on its page', () => {
  const have = words('src/pages/Class/Guide.tsx'), page = old.tab('builds/bloodripper');
  expect(page).toContain('Craft the <b>War Sickle</b> at the Modular Workbench.');
  for (const text of [
    'at the Modular Workbench. The best blade or body material is', 'which also adds a 20 to 40% chance to cast Triple Nimbus Array on hit.', 'by material. This is the main part alone: handles and other parts add to it.',
    'Strong unique weapons that suit the same stats. Abilities that name your class weapon will not trigger with them.', 'Ranks 1 to 5 cost 1, 2, 3, 3 and 3 points. All of these at rank 1 cost', 'Both totals include rank 1 of the skills in between:',
  ]) {
    expect(plain(page)).toContain(text);
    expect(have).toContain(text);
  }
  const codex = plain(file('../content/codex/index.html'));
  for (const text of [
    'don\'t name it, so they are the likeliest to keep working beside another class\'s weapon.', 'The pack files name no special technique for this weapon. It relies on ordinary attacks plus the skills below.',
    'Levels come from hits and kills with the weapon in hand; target dummies give nothing.', 'Nothing other classes key off.', 'No skill here needs a particular effect on the enemy, so any partner works.', 'See which classes link up with these',
  ]) {
    expect(codex).toContain(text);
    expect(have).toContain(text);
  }
});

test('the combos page keeps its words', () => {
  const have = words('src/pages/Guide/Combos.tsx'), codex = plain(file('../content/codex/index.html'));
  for (const text of [
    'Choose two classes to see how they feed each other: what one puts on enemies, and what the other gets for it.', 'No direct effect links found. They can still cover for each other, but neither sets the other up.', 'so nothing competes for your hand.', 'You swing one at a time, so choose a main.',
    "Links come from the skill text and haven't been tested in play. Some effects triggered by skills may not count as your own cast or hit.", 'The number counts shared effects and recommended pairs. It shows how much two classes interact, not how strong they are.', 'Pick two different classes.', 'No shared effects',
  ]) {
    expect(codex).toContain(text);
    expect(have).toContain(text);
  }
});

test('the material table of a class is worked out as the old page did', () => {
  expect(texts.classes['bloodripper']!.material).toMatchObject({what: 'War Sickle blade damage', rows: expect.arrayContaining([['Charged Auric', 16.8]])});
  expect(texts.classes['mercenary']!.material).toBeNull();
  const page = plain(old.tab('builds/bloodripper'));
  for (const [name, value] of texts.classes['bloodripper']!.material!.rows) expect(page).toContain(`${name} ${value}`);
});

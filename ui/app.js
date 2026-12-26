// The frame around every screen: menu, search, Back, and the pages drawn from data.
import {el, get, settings} from './dom.js';
import {start as warmUp} from './engine.js';
import {fold, guideShown, pageShown, short} from './logic.js';
import * as builder from './builder.js';

const $ = id => document.getElementById(id), page = $('page'), view = $('view'), maker = $('builder'), q = $('q');
const HOME = 'home', MAKE = '/builder', COMBOS = '/api/builder/combos', GUIDE = '/api/builder/guide/';
let NAV = [], CLASSES = [], SETTINGS = null, here = null, ticket = 0;

function show(which) {
  for (const part of [page, view, maker]) part.hidden = part !== which;
  if (which === view) view.scrollTop = 0;
}
/** Highlights the group and page that `url` belongs to, and lists the pages of that group. */
function mark(url) {
  const base = url.split('#')[0], all = NAV.flatMap(g => g.items.map(i => [g, i]));
  const [g, item] = all.find(([, i]) => i.url === url) || all.find(([, i]) => i.url.includes('#') && url.startsWith(i.url + '/')) || all.find(([, i]) => i.url.split('#')[0] === base && (!i.url.includes('#') || base.includes('codex'))) || [];
  const current = (b, on) => (on && b.setAttribute('aria-current', 'page'), b);
  $('tabs').replaceChildren(current(el('button', {textContent: 'Home', onclick: () => open(HOME)}), url === HOME), ...NAV.flatMap(group => [
    current(el('button', {textContent: group.title, onclick: () => open(group.items[0].url)}), group === g),
    ...(group === g && g.items.length > 1 ? [el('div', {}, g.items.map(i => current(el('button', {textContent: i.title, onclick: () => open(i.url)}), i === item)))] : []),
  ]));
  menu(false);
}
function menu(on) {
  $('tabs').classList.toggle('open', on);
  $('menu').setAttribute('aria-expanded', on);
}
/** Jumps to `find` inside the open page: uses the page's own search box if it has one. */
function jump(find) {
  if (!find) return;
  const w = page.contentWindow, d = w.document, box = ['gq', 'sq', 'tq'].map(i => d.getElementById(i)).find(Boolean);
  if (box) {
    box.value = find;
    box.dispatchEvent(new Event('input', {bubbles: true}));
    return;
  }
  w.getSelection().removeAllRanges();
  w.find(find, false, false, true);
}
/** Each screen has its own address, so the browser's Back button, bookmarks and links work. */
const address = url => url === HOME ? '/' : '/#' + url;
const known = url => url === HOME || url === MAKE || url === COMBOS || url.startsWith(GUIDE) || url.startsWith('search:') || NAV.some(g => g.items.some(i => i.url.split('#')[0] === url.split('#')[0]));
function open(url, find = '', keep = true) {
  if (keep && here && here.url !== url) history.pushState({url, find, depth: (history.state?.depth ?? 0) + 1}, '', address(url));
  else history.replaceState({url, find, depth: history.state?.depth ?? 0}, '', address(url));
  turnTo(url, find);
}
function turnTo(url, find) {
  here = {url, find};
  $('back').disabled = !history.state?.depth;
  ticket++;
  if (!url.startsWith('search:')) q.value = '';
  mark(url);
  if (url === HOME) return home();
  if (url.startsWith('search:')) return search(url.slice(7));
  if (url === MAKE) return show(maker), builder.shown();
  if (url === COMBOS) return combos();
  if (url.startsWith(GUIDE)) return guide(url);
  const [base, hash = ''] = url.split('#');
  if (base.startsWith('/api/table/')) return table(base, find);
  show(page);
  if (page.dataset.base === base) {
    const w = page.contentWindow;
    if (w.location.hash.slice(1) !== hash) w.location.replace(url);
    else if (!find) w.scrollTo(0, 0);
    setTimeout(() => jump(find), 80);
    return;
  }
  page.dataset.base = base;
  page.onload = () => setTimeout(() => jump(find), 80);
  page.contentWindow.location.replace(url);
}
/** Opens a guide build, unless the site hides it. */
async function guide(url) {
  const mine = ticket;
  try {
    if (!guideShown(SETTINGS, url.slice(GUIDE.length))) throw Error('This guide build is not available at the moment.');
    await builder.start(url);
    if (mine === ticket) open(MAKE, '', false);
  } catch (e) {
    if (mine !== ticket) return;
    view.replaceChildren(el('h1', {textContent: 'No build here'}), el('p', {textContent: e.message}), el('button', {className: 'btn', textContent: 'Combo library', onclick: () => open(COMBOS)}));
    show(view);
  }
}
/** The guide pages keep their build links hidden until the settings allow them. */
function offerBuilds(d) {
  for (const cell of d.querySelectorAll('[data-guide]')) cell.hidden = !guideShown(SETTINGS, cell.dataset.guide);
  for (const head of d.querySelectorAll('[data-guides]')) head.hidden = !head.closest('table').querySelector('[data-guide]:not([hidden])');
}
const back = () => { if (history.state?.depth) history.back(); };
/** The address someone came with. An unknown one leads home. */
function asked() {
  if (location.pathname === MAKE) return MAKE;
  let url = location.hash.slice(1);
  try { url = decodeURIComponent(url); } catch {}
  return known(url) ? url : HOME;
}
addEventListener('popstate', e => {
  const {url, find = ''} = e.state ?? {url: asked()};
  if (!e.state) history.replaceState({url, find, depth: 0}, '');
  turnTo(url, find);
  if (url.startsWith('search:')) q.value = url.slice(7);
});

async function home() {
  const mine = ticket, saved = await get('/api/builder/saved');
  if (mine !== ticket) return;
  const G = '/pages/max-damage.html#', SPELL = '/pages/max-spell.html', top = pageShown(SETTINGS, G), spell = pageShown(SETTINGS, SPELL);
  const start = async url => { await builder.start(url); open(MAKE); };
  const best = (name, num, why, url) => el('button', {onclick: () => open(url)}, el('b', {textContent: name}), el('strong', {textContent: num}), el('span', {textContent: why}));
  const link = (t, u) => el('button', {className: 'btn', textContent: t, onclick: () => open(u)});
  view.replaceChildren(
    el('h1', {textContent: 'Superior Builds'}),
    el('p', {textContent: 'Builds, damage math and class data for Superior RPG.'}),
    el('div', {className: 'start'},
      el('div', {}, el('h2', {textContent: 'Make your own build'}),
        el('p', {textContent: 'Choose classes, skills, gear, curios, spells and passives. The app works out the damage while you build, and writes the result as text for Discord.'}),
        el('div', {className: 'row'}, el('button', {className: 'btn main', textContent: 'New build', onclick: () => start('/api/builder/new')}), link('Combo library', COMBOS))),
      el('div', {className: 'list'}, el('h3', {textContent: 'Your builds'}),
        ...saved.builds.slice(0, 5).map(b => el('button', {className: 'line', onclick: () => start('/api/builder/saved/' + b.id)}, el('b', {textContent: b.name}), el('span', {textContent: short(b.dps) + ' DPS'}))),
        !saved.builds.length && el('p', {textContent: 'None yet. Builds save themselves after the first change.'}),
        saved.builds.length > 5 && el('button', {className: 'btn quiet', textContent: `All ${saved.builds.length} builds`, onclick: () => { open(MAKE); builder.builds(); }}))),
    ...(top || spell ? [el('h2', {textContent: 'Highest damage'}),
    el('p', {textContent: 'Estimates from the pack’s code and data, before armor and critical hits. Not tested in game.'}),
    top && el('div', {className: 'top3'},
      best('Endless Greater Lightning Beam', '50,000 to 350,000 per second', 'Per target. Best for groups and anything without a damage cap.', G + 'beam'),
      best('Worldeater Hammerfall', '87,000 to 1.6 million', 'One slam every 2 minutes with 256 Aegis.', G + 'slam'),
      best('Ragnarök execute', 'All remaining health', 'Works from full health at 30 Bleeding stacks.', G + 'execute')),
    el('div', {className: 'go'}, top && link('Compare all Greater Beams', G + 'beams'), spell && link('Best spell build', SPELL))].filter(Boolean) : []),
    el('h2', {textContent: 'Builds by class'}),
    el('div', {className: 'cls'}, CLASSES.map(c => el('button', {vars: {'--c': c.color}, onclick: () => open('/pages/all-builds.html#builds/' + c.id)}, el('b', {textContent: c.name}), el('span', {textContent: c.role})))));
  show(view);
}

const points = (kind, list) => el('ul', {className: 'pm ' + kind}, list.map(t => el('li', {textContent: t})));
async function combos() {
  const mine = ticket, every = (await get(COMBOS)).map((c, n) => ({...c, n}));
  if (mine !== ticket) return;
  const all = every.filter(c => !c.guide || guideShown(SETTINGS, c.guide));
  const NAMES = {'Class pair': 'Class pairs', 'Class build': 'Class builds', 'Guide build': 'Guide builds', Mechanic: 'Shared mechanics'};
  let kind = '';
  const cards = all.map(c => ({c, text: fold(JSON.stringify(c)), node: el('article', {className: 'combo'},
    el('div', {}, el('h2', {textContent: c.name}), el('span', {className: 'mut small', textContent: c.classes.map(id => CLASSES.find(x => x.id === id)?.name ?? id).join(', ')})),
    ...c.why.map(w => el('p', {textContent: w})), points('good', c.strengths), points('bad', c.weaknesses),
    el('button', {className: 'btn', textContent: 'Open in the builder', onclick: async () => { await builder.start(`${COMBOS}/${c.n}`); open(MAKE); }}))}));
  const box = el('input', {type: 'search', placeholder: 'Filter by name, skill or effect', ariaLabel: 'Filter combos'}), count = el('output'), list = el('div', {className: 'combos'});
  const who = el('select', {ariaLabel: 'Class'}, el('option', {value: '', textContent: 'Any class'}), CLASSES.map(c => el('option', {value: c.id, textContent: c.name})));
  const chips = ['', ...new Set(all.map(c => c.kind))].map(k => el('button', {className: 'chip', textContent: NAMES[k] ?? 'All', onclick: () => { kind = k; draw(); }, value: k}));
  function draw() {
    const w = fold(box.value.trim()).split(/\s+/);
    const hit = cards.filter(({c, text}) => (!kind || c.kind === kind) && (!who.value || c.classes.includes(who.value)) && w.every(t => text.includes(t)));
    for (const c of chips) c.setAttribute('aria-pressed', c.value === kind);
    list.replaceChildren(...hit.map(h => h.node));
    count.textContent = `${hit.length} of ${all.length}`;
  }
  box.oninput = who.onchange = draw;
  draw();
  view.replaceChildren(el('h1', {textContent: 'Combo library'}), el('p', {textContent: 'Which classes, skills and effects feed each other, and where each combination is weak. Open one to change it and see its damage.'}),
    el('div', {className: 'ctl'}, chips, who, box, count), list);
  show(view);
}

async function table(url, find) {
  const mine = ticket, t = await get(url);
  if (mine !== ticket) return;
  const at = t.columns.map((c, i) => i), main = at.filter(i => !t.details.includes(t.columns[i])), more = at.filter(i => t.details.includes(t.columns[i])), name = t.columns.indexOf(t.name);
  const rows = t.rows.map(r => {
    const tr = el('tr', {}, main.map(i => el('td', {textContent: r[i], className: i === name ? 'n' : t.columns[i] === 'Rule' || t.columns[i] === 'ID' ? 'rule' : ''})));
    const row = {cells: r, text: fold(r.join(' ')), name: fold(r[name]), tr, extra: null};
    if (more.length) {
      tr.className = 'can';
      tr.tabIndex = 0;
      tr.setAttribute('aria-expanded', 'false');
      row.toggle = () => {
        if (row.extra) {
          row.extra.remove();
          row.extra = null;
        } else {
          row.extra = el('tr', {}, el('td', {colSpan: main.length}, el('div', {className: 'more'}, more.filter(i => r[i]).map(i => el('div', {}, el('b', {textContent: t.columns[i]}), r[i])))));
          tr.after(row.extra);
        }
        tr.setAttribute('aria-expanded', !!row.extra);
      };
      tr.onclick = () => { if (!String(getSelection())) row.toggle(); };
      tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.toggle(); } };
    }
    return row;
  });
  const box = el('input', {type: 'search', placeholder: 'Filter this list', ariaLabel: 'Filter this list', value: find}), count = el('output'), body = el('tbody');
  const picks = t.filters.map(f => {
    const i = t.columns.indexOf(f);
    return [i, el('select', {ariaLabel: f, onchange: () => draw()}, el('option', {value: '', textContent: 'Any ' + f.toLowerCase()}), [...new Set(t.rows.map(r => r[i]))].sort().map(v => el('option', {textContent: v})))];
  });
  function draw() {
    const f = fold(box.value.trim()), w = f.split(/\s+/), hit = rows.filter(r => w.every(x => r.text.includes(x)) && picks.every(([i, s]) => !s.value || r.cells[i] === s.value));
    if (f) hit.sort((a, b) => (b.name === f) - (a.name === f));
    body.replaceChildren(...hit.flatMap(r => r.extra ? [r.tr, r.extra] : [r.tr]));
    count.textContent = `${hit.length} of ${rows.length}`;
    return hit;
  }
  box.oninput = draw;
  const first = draw()[0];
  if (find && first?.name === fold(find) && first.toggle) first.toggle();
  view.replaceChildren(el('h1', {textContent: t.title}), el('p', {textContent: t.note + (more.length ? ' Select a row to see more.' : '')}), el('div', {className: 'ctl'}, box, picks.map(p => p[1]), count),
    el('table', {}, el('thead', {}, el('tr', {}, main.map(i => el('th', {textContent: t.columns[i]})))), body));
  show(view);
}

async function search(text) {
  const mine = ticket, found = await get('/api/search?q=' + encodeURIComponent(text)), hits = found.filter(h => pageShown(SETTINGS, h.url));
  if (mine !== ticket) return;
  const groups = [...new Set(hits.map(h => h.section))], list = el('div'), chips = el('div', {className: 'ctl'});
  const draw = g => {
    for (const c of chips.children) c.setAttribute('aria-pressed', c.value === g);
    list.replaceChildren(...hits.filter(h => !g || h.section === g).map(h => el('button', {className: 'hit', onclick: () => open(h.url, h.find)}, el('b', {textContent: h.title}), el('small', {textContent: h.section}), el('span', {textContent: h.snippet}))));
  };
  if (groups.length > 1) chips.append(...['', ...groups].map(g => el('button', {className: 'chip', value: g, textContent: g ? `${g} ${hits.filter(h => h.section === g).length}` : `All ${hits.length}`, onclick: () => draw(g)})));
  draw('');
  view.replaceChildren(el('h1', {textContent: hits.length ? `Results for “${text}”` : `Nothing found for “${text}”`}),
    ...(!hits.length ? [el('p', {textContent: 'Try fewer words or a shorter part of the name.'})] : found.length >= 80 ? [el('p', {textContent: 'Showing the first 80. Add a word to narrow it down.'})] : []), chips, list);
  show(view);
}
// Typing replaces the current search instead of adding a Back step for every letter.
function type() {
  const text = q.value.trim(), searching = here?.url.startsWith('search:');
  if (text) {
    if (here?.url !== 'search:' + text) open('search:' + text, '', !searching);
  } else if (searching) back();
}
let wait;
q.oninput = () => { clearTimeout(wait); wait = setTimeout(type, 120); };
q.onkeydown = e => { if (e.key === 'Enter') { clearTimeout(wait); type(); } };
$('back').onclick = back;
$('menu').onclick = () => menu(!$('tabs').classList.contains('open'));
const keys = e => {
  if (e.ctrlKey && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    q.focus();
    q.select();
  } else if (e.altKey && e.key === 'ArrowLeft') {
    e.preventDefault();
    back();
  }
};
addEventListener('keydown', keys);
addEventListener('keydown', e => { if (!maker.hidden) builder.keys(e); });
page.addEventListener('load', () => {
  page.contentWindow.addEventListener('keydown', keys);
  offerBuilds(page.contentDocument);
  // Links inside a page can lead to another entry of the menu.
  const w = page.contentWindow, moved = () => { if (!page.hidden) mark(w.location.pathname + w.location.hash); };
  w.addEventListener('moved', moved);
  w.addEventListener('hashchange', moved);
});

Promise.all([get('/api/nav'), get('/api/classes'), settings()]).then(([nav, classes, chosen]) => {
  SETTINGS = chosen;
  NAV = nav.map(g => ({...g, items: g.items.filter(i => pageShown(chosen, i.url))})).filter(g => g.items.length);
  CLASSES = classes;
  builder.setup(maker, classes);
  const first = asked();
  open(first);
  if (first.startsWith('search:')) q.value = first.slice(7);
  // The first screen is up, so now is a good time to get the engine.
  setTimeout(warmUp, 300);
}).catch(e => view.replaceChildren(el('h1', {textContent: 'The app could not load its data'}), el('p', {textContent: String(e.message ?? e)})));

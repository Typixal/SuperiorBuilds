// The build maker: a character sheet on the left, live results on the right.
import {el, get, post, copy, own, icon, select, dialog} from './dom.js';
import * as L from './logic.js';

const API = '/api/builder/', ARMOR = ['Helmet', 'Chestplate', 'Leggings', 'Boots'];
const TABS = [['gear', 'Gear'], ['classes', 'Classes'], ['spells', 'Spells'], ['passives', 'Passives'], ['more', 'More'], ['compare', 'Compare'], ['results', 'Results']];
let root, cat, items, colors = {};
/** The open build, its undo steps, and the last answer about it. */
let b, hist, result, lastDps;
let tab = 'gear', at = null, classAt = 0, against = null, ticket = 0;
let saveTimer, dirty = false, problem = '';

const title = s => s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const by = (list, id) => list.find(x => x.id === id);
const classOf = id => by(cat.classes, id);
const colored = (id, name) => el('b', {className: 'who', textContent: name, vars: {'--c': colors[id]}});

export function setup(where, classes) {
  root = where;
  colors = Object.fromEntries(classes.map(c => [c.id, c.color]));
  // Phones often close a hidden page without saying so.
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.hidden && flush());
}
async function load() {
  if (cat) return;
  cat = await get(API + 'catalog');
  items = new Map(cat.items.map(i => [i.id, i]));
}
/** Opens the build at `url` in the builder. */
export async function start(url) {
  await load();
  use(await get(url));
}
export async function shown() {
  if (b) return;
  root.replaceChildren(el('p', {className: 'work mut', textContent: 'Loading the pack’s items…'}));
  try {
    const {builds} = await get(API + 'saved');
    const last = builds.find(x => !x.failed);
    await start(API + (last ? 'saved/' + last.id : 'new'));
  } catch (e) {
    root.replaceChildren(el('p', {className: 'work', textContent: `The builder could not open. ${e.message}`}));
  }
}
function use(build) {
  flush();
  b = build;
  hist = L.history();
  hist.add(JSON.stringify(b));
  at = null;
  classAt = 0;
  result = lastDps = null;
  against = null;
  problem = '';
  if (tab === 'compare') tab = 'gear';
  draw();
  work_out();
}

/** Every edit goes through here: it can be undone, is saved, and is worked out again. */
function change(edit) {
  edit(b);
  hist.add(JSON.stringify(b));
  changed();
}
function changed() {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 250);
  draw();
  work_out();
}
function step(way) {
  const state = hist[way]();
  if (!state) return;
  Object.assign(b, JSON.parse(state), {id: b.id});
  changed();
}
function flush() {
  clearTimeout(saveTimer);
  if (!dirty) return;
  dirty = false;
  try {
    b.id = own.save(b).id;
    problem = '';
  } catch (e) {
    problem = e.message;
  }
  state();
}
/** Deletes a saved build. If it is the open one, a new build takes its place. */
async function remove(id) {
  const next = b?.id === id && await get(API + 'new');
  // Or the last change would save it again.
  if (next) dirty = false;
  own.remove(id);
  if (next) use(next);
}
/** A button that deletes at the second press. */
function deleter(onclick, more = {}) {
  const e = el('button', {className: 'btn quiet', textContent: 'Delete', ...more, onclick: () => {
    if (e.classList.contains('no')) return onclick();
    e.className = 'btn no';
    e.textContent = 'Delete for good?';
  }, onblur: () => {
    e.className = 'btn quiet';
    e.textContent = 'Delete';
  }});
  return e;
}
async function work_out() {
  const mine = ++ticket, before = result?.report.dps;
  try {
    const r = await post(API + 'evaluate', b);
    if (mine !== ticket) return;
    result = r;
    lastDps = before == null ? null : r.report.dps - before;
  } catch (e) {
    if (mine !== ticket) return;
    result = null;
    toast(e.message);
  }
  results();
  if (tab === 'spells' || tab === 'compare') work();
}
export function keys(e) {
  if (!b || !e.ctrlKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/checkbox|radio/.test(e.target.type) || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  if (key === 'z' || key === 'y') {
    e.preventDefault();
    step(key === 'y' || e.shiftKey ? 'redo' : 'undo');
  }
}
function toast(text) {
  document.getElementById('toast')?.remove();
  const t = el('div', {id: 'toast', role: 'status', textContent: text});
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

// ---- frame ----

/** Draws everything again and puts the keyboard focus back where it was. */
function draw() {
  const k = root.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  const scroll = root.querySelector('.work')?.scrollTop ?? 0, side = root.querySelector('.results')?.scrollTop ?? 0;
  const [undo, redo] = hist.can();
  const act = (text, onclick, className = 'btn', more = {}) => el('button', {className, textContent: text, onclick, k: 'act ' + text, ...more});
  root.replaceChildren(
    el('div', {className: 'bar'},
      el('input', {className: 'name', value: b.name, ariaLabel: 'Build name', maxLength: 80, k: 'name', onchange: e => change(b => (b.name = e.target.value.trim() || 'New build'))}),
      el('button', {className: 'dps', title: 'Show the results', k: 'dps', onclick: () => { tab = 'results'; draw(); }}), el('span', {className: 'mut small', id: 'state'}),
      act('Undo', () => step('undo'), 'btn quiet', {disabled: !undo, title: 'Ctrl+Z'}), act('Redo', () => step('redo'), 'btn quiet', {disabled: !redo, title: 'Ctrl+Y'}),
      deleter(() => remove(b.id).then(() => toast('Build deleted')).catch(e => toast(e.message)), {k: 'act Delete', title: 'Delete this build'}),
      act('Builds', builds), act('Import', importing), act('Export', exporting, 'btn main')),
    el('div', {className: 'steps', role: 'tablist'}, TABS.map(([id, name]) => {
      const n = {classes: b.classes.length, spells: b.spells.length, passives: b.passives.length}[id];
      return el('button', {role: 'tab', k: 'tab ' + id, className: id === 'results' ? 'narrow' : '', attrs: {'aria-selected': id === tab}, onclick: () => { tab = id; passive.order = null; draw(); root.querySelector('.work').scrollTop = 0; }}, name, n > 0 && el('small', {textContent: n}));
    })),
    el('div', {className: 'work' + (tab === 'results' ? ' off' : '')}),
    el('aside', {className: 'results' + (tab === 'results' ? ' on' : ''), ariaLabel: 'Results'}));
  state();
  work();
  results();
  root.querySelector('.work').scrollTop = scroll;
  const row = root.querySelector('.steps'), chosen = row.querySelector('[aria-selected=true]');
  row.scrollLeft = chosen.offsetLeft - row.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
  root.querySelector('.results').scrollTop = side;
  if (k) root.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll: true});
}
function state() {
  const s = root.querySelector('#state');
  if (!s) return;
  s.textContent = problem ? `Not saved: ${problem}` : b.id ? 'Saved' : 'Not saved yet';
  root.querySelector('[data-k="act Delete"]').hidden = !b.id;
}
function work() {
  const box = root.querySelector('.work');
  const k = box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  box.replaceChildren(...[{gear, classes, spells, passives, more, compare, results: () => []}[tab]()].flat());
  if (k) box.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll: true});
}

// ---- choosing ----

/**
 * A list to choose from, best first. `rank` is the place the server should try every choice in;
 * `line` writes what a choice does; `rarity` adds the rarity list.
 */
function choose({name, list, filters = [], rank, line, rarity, fit, head, done}) {
  let gains = null, sort = rank ? 'dps' : 'name', shown = 80, asked = 0;
  const pictures = list.some(x => Number.isInteger(x.icon));
  const box = el('input', {type: 'search', placeholder: 'Name, stat or effect', ariaLabel: 'Search'}), count = el('output'), body = el('div', {className: 'choices'});
  const pickers = filters.map(([key, label]) => [key, select({ariaLabel: label, onchange: draw}, [['', `Any ${label}`], ...[...new Set(list.map(x => x[key]).filter(Boolean))].sort().map(v => [v, title(v)])], '')]);
  const rare = rarity && select({ariaLabel: 'Rarity', onchange: () => { ask(); draw(); }}, cat.rarities.map(r => [r, title(r)]), choose.rarity ?? 'mythic');
  const order = rank && select({ariaLabel: 'Order', onchange: () => { sort = order.value; draw(); }}, [['dps', 'Most damage first'], ['name', 'By name']], sort);
  const only = fit && el('input', {type: 'checkbox', checked: true, onchange: draw});
  const win = dialog(name, head && el('div', {className: 'ctl'}, head), el('div', {className: 'ctl'}, box, rare, pickers.map(p => p[1]), order, fit && el('label', {className: 'tick'}, only, 'Only what fits'), count), body);
  function draw() {
    const all = L.pick(list, {text: box.value, sort, gains, filters: Object.fromEntries(pickers.map(([k, s]) => [k, s.value]))})
      .filter(x => (!only?.checked || !gains || x.id in gains) && (!rare || !x.values || x.values[rare.value]));
    count.textContent = `${all.length} found`;
    body.classList.toggle('bare', !pictures);
    body.replaceChildren(...all.slice(0, shown).map(x => el('button', {className: 'choice', onclick: () => { choose.rarity = rare?.value ?? choose.rarity; win.close(); done(x, rare?.value); }},
      pictures && icon(x.icon), el('span', {}, el('b', {textContent: x.name}), el('small', {textContent: line(x, rare?.value)})), gains && gainOf(gains[x.id]))),
      all.length > shown && el('button', {className: 'btn', textContent: `Show ${Math.min(80, all.length - shown)} more`, onclick: () => { shown += 80; draw(); }}) || '',
      !all.length && el('p', {className: 'mut say', textContent: 'Nothing matches. Try fewer words or clear a filter.'}) || '');
  }
  async function ask() {
    if (!rank) return;
    const mine = ++asked;
    try {
      const r = await post(API + 'rank', {build: b, place: {...rank, rarity: rare?.value ?? ''}});
      if (mine === asked) gains = r.gains;
    } catch (e) {
      toast(e.message);
    }
    draw();
  }
  box.oninput = () => { shown = 80; body.scrollTop = 0; draw(); };
  win.addEventListener('keydown', e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    const all = [...body.querySelectorAll('.choice')], n = all.indexOf(document.activeElement);
    (e.key === 'ArrowDown' ? all[n + 1] : n > 0 ? all[n - 1] : box)?.focus();
  });
  box.onkeydown = e => { if (e.key === 'Enter') body.querySelector('.choice')?.click(); };
  box.focus();
  draw();
  ask();
}
function gainOf(v) {
  if (v == null) return el('span', {className: 'gain mut small', textContent: 'no numbers'});
  const text = L.gain(v);
  return el('span', {className: 'gain ' + (text[0] === '+' ? 'plus' : text[0] === '-' ? 'minus' : 'mut')}, text, el('small', {textContent: ' DPS'}));
}
const statText = x => (x.stats ?? []).map(s => s.text).join(', ');
function itemLine(i) {
  const main = [i.damage != null && `${i.damage} damage`, i.speed != null && `${i.speed} speed`, i.armor > 0 && `${i.armor} armor`, i.toughness > 0 && `${i.toughness} toughness`];
  return [i.kind, ...main, statText(i), i.text].filter(Boolean).join(' · ');
}

// ---- gear ----

const same = (p, q) => p && q && p.on === q.on && (p.n ?? 0) === (q.n ?? 0);
const label = p => (p.on === 'armor' ? ARMOR[p.n] : p.on === 'curio' ? title(b.curios[p.n].slot) : title(p.on));
function nameOf(g) {
  if (g.item) return items.get(g.item)?.name ?? g.item;
  if (!g.parts) return '';
  const head = L.partRows(cat, g.parts).filter(r => r.part).map(r => r.part).find(p => L.isMainPart(p.id)) ?? g.parts;
  return `${by(cat.materials, head.material)?.name.trim() ?? ''} ${cat.parts[head.id]?.name ?? head.id}`.trim().replace(/ (Blade|Axe Head)$/, m => (m === ' Blade' ? '' : ' Axe'));
}
const pictureOf = g => items.get(g.item)?.icon ?? by(cat.materials, g.parts?.slots?.[0]?.material ?? g.parts?.material)?.icon;
const dots = g => el('span', {className: 'dots', title: `${g.affixes.length} affixes, ${g.gems.length} gems, ${g.enchants.length} enchantments`},
  [...g.affixes, ...g.gems].map(u => el('i', {vars: {'--c': `var(--${u.rarity})`}})), g.enchants.length > 0 && el('i', {vars: {'--c': 'var(--link)'}}));

function press(p) {
  const g = L.gearAt(b, p);
  at = p;
  work();
  // On a phone the details stand above the slots.
  if (matchMedia('(max-width:860px)').matches) root.querySelector('.work').scrollTop = 0;
  if (!g.item && !g.parts) (p.on === 'weapon' ? workshop : chooseItem)(p);
}
function slot(p) {
  const g = L.gearAt(b, p), name = nameOf(g);
  return el('button', {className: 'slot' + (name ? '' : ' empty'), k: `slot ${p.on} ${p.n ?? 0}`, onclick: () => press(p), attrs: {'aria-pressed': !!same(at, p)}},
    icon(name ? pictureOf(g) : null), el('span', {}, el('b', {textContent: name || label(p)}), name && el('small', {}, label(p), dots(g))));
}
function cell(n, extra) {
  const p = {on: 'curio', n}, g = b.curios[n].gear, name = nameOf(g);
  return el('button', {className: `cell${name ? '' : ' empty'}${extra ? ' extra' : ''}`, k: `slot curio ${n}`, onclick: () => press(p), title: (name || `Empty ${label(p)} slot`) + (extra ? ' (more than the pack gives)' : ''), ariaLabel: `${label(p)}: ${name || 'empty'}`, attrs: {'aria-pressed': !!same(at, p)}},
    name ? icon(pictureOf(g)) : '+');
}
function gear() {
  const groups = L.slotGroups(b, cat.default_slots), known = new Set(groups.map(g => g.slot));
  const others = [...new Set(cat.items.flatMap(i => i.slots))].filter(s => !known.has(s)).sort();
  const doll = el('div', {className: 'doll'},
    el('div', {}, el('h3', {textContent: 'Weapons'}), el('div', {className: 'pair'}, slot({on: 'weapon'}), slot({on: 'offhand'}))),
    el('div', {}, el('h3', {textContent: 'Armor'}), el('div', {className: 'pair'}, ARMOR.map((_, n) => slot({on: 'armor', n})))),
    el('div', {}, el('h3', {textContent: 'Curios'}), groups.map(g => el('div', {className: 'curio'},
      el('span', {textContent: title(g.slot)}),
      el('div', {className: 'cells'}, g.at.map((n, i) => cell(n, i >= g.normal))),
      el('div', {className: 'pm2'},
        el('button', {className: 'step', textContent: '−', k: 'less ' + g.slot, ariaLabel: `Remove a ${title(g.slot)} slot`, disabled: !g.at.length, onclick: () => { at = null; change(b => L.removeSlot(b, g.slot)); }}),
        el('button', {className: 'step', textContent: '+', k: 'add ' + g.slot, ariaLabel: `Add a ${title(g.slot)} slot`, onclick: () => { at = null; change(b => L.addSlot(b, g.slot)); }})))),
      others.length > 0 && select({k: 'other', ariaLabel: 'Add another kind of slot', onchange: e => change(b => L.addSlot(b, e.target.value))}, [['', 'Add another kind of slot'], ...others.map(s => [s, title(s)])], '')));
  return el('div', {className: 'sheet'}, doll, at && L.gearAt(b, at) ? look(at) : el('div', {className: 'look hint'}, el('p', {className: 'mut', textContent: 'Select a slot to choose an item. Affixes, gems, enchantments and weapon parts show up here.'})));
}
function chooseItem(p) {
  const here = {
    weapon: i => /^(Weapon|Tool)$/.test(i.category), offhand: i => /^(Weapon|Tool|Shield)$/.test(i.category),
    armor: i => i.kind === ARMOR[p.n], curio: i => i.slots.includes(b.curios[p.n].slot),
  }[p.on];
  const list = cat.items.filter(here), hand = p.on === 'weapon' || p.on === 'offhand';
  choose({name: `Choose: ${label(p)}`, list, rank: {kind: p.on, n: p.n ?? 0}, line: itemLine, filters: [...(hand ? [['kind', 'kind']] : []), ['mod', 'mod']],
    head: hand && weaponTabs(p, false), done: x => change(b => L.equip(L.gearAt(b, p), x.id))});
}
/** Switches between the workshop and the list of named items. */
function weaponTabs(p, modular) {
  const go = (text, on, open) => el('button', {textContent: text, attrs: {'aria-pressed': on}, onclick: () => { document.querySelector('dialog[open]').close(); open(p); }});
  return el('div', {className: 'seg'}, go('Modular weapons', modular, workshop), go(p.on === 'offhand' ? 'Shields and items' : 'Named weapons', !modular, chooseItem));
}
/** Every kind of modular weapon in the material you pick. The parts can be changed afterwards. */
function workshop(p) {
  let gains = null, asked = 0;
  const now = L.gearAt(b, p).parts?.slots?.[0]?.material;
  const box = el('input', {type: 'search', placeholder: 'Katana, bow, class name', ariaLabel: 'Search', oninput: draw}), body = el('div', {className: 'kinds bare'});
  const metals = [...cat.materials].sort((a, b) => a.name.localeCompare(b.name)).map(m => [m.id, m.name.trim()]);
  const material = select({ariaLabel: 'Material', onchange: ask}, metals, workshop.material ?? now ?? 'diamond');
  const win = dialog(`Build: ${label(p)}`, el('div', {className: 'ctl'}, weaponTabs(p, true)),
    el('div', {className: 'ctl'}, box, el('label', {className: 'tick'}, 'Made of', material)), body);
  function draw() {
    const found = new Set(L.pick(cat.weapons.map(w => ({...w, text: `${w.group} ${w.classes.join(' ')}`})), {text: box.value, sort: 'name', filters: {}}).map(w => w.id));
    const list = cat.weapons.filter(w => found.has(w.id));
    body.replaceChildren(...L.weaponGroups(list, b.classes.map(c => by(cat.classes, c.id)?.name)).map(g => el('section', {}, el('h3', {textContent: g.name}),
      el('div', {className: 'cards'}, g.list.map(w => el('button', {className: 'choice', k: w.id, onclick: () => {
        workshop.material = material.value;
        win.close();
        at = p;
        change(b => L.equipParts(L.gearAt(b, p), L.withMaterial(cat, w.part, material.value)));
      }}, el('span', {}, el('b', {textContent: w.name}), el('small', {textContent: [w.hands > 1 ? 'Two hands' : 'One hand', w.classes.join(', ')].filter(Boolean).join(' · ')})), gains && gainOf(gains[w.id])))))),
      !list.length && el('p', {className: 'mut say', textContent: 'Nothing matches. Try fewer words.'}) || '');
  }
  async function ask() {
    const mine = ++asked;
    draw();
    try {
      const r = await post(API + 'rank', {build: b, place: {kind: 'modular', on: p.on, material: material.value}});
      if (mine === asked) gains = r.gains;
    } catch (e) {
      toast(e.message);
    }
    draw();
  }
  box.onkeydown = e => { if (e.key === 'Enter') body.querySelector('.choice')?.click(); };
  box.focus();
  ask();
}
function look(p) {
  const g = L.gearAt(b, p), item = items.get(g.item), name = nameOf(g);
  const edit = f => change(b => f(L.gearAt(b, p)));
  const set = item && cat.sets.find(s => s.items.includes(item.id));
  return el('div', {className: 'look'},
    el('header', {}, icon(name ? pictureOf(g) : null, 48), el('div', {className: 'grow'}, el('h2', {textContent: name || `No ${label(p).toLowerCase()}`}),
      item && el('p', {className: 'mut small', textContent: [item.kind, item.mod, item.sources.length && 'From: ' + item.sources.join(', ')].filter(Boolean).join(' · ')}))),
    el('div', {className: 'row'}, ...(p.on === 'weapon' || p.on === 'offhand' ? [
      el('button', {className: 'btn' + (name ? '' : ' main'), textContent: name ? 'Modular weapons' : 'Build a modular weapon', k: 'build', onclick: () => workshop(p)}),
      el('button', {className: 'btn', textContent: p.on === 'offhand' ? 'Shields and items' : 'Named weapons', k: 'change', onclick: () => chooseItem(p)})]
      : [el('button', {className: 'btn', textContent: name ? 'Change' : 'Choose', k: 'change', onclick: () => chooseItem(p)})]),
      name && el('button', {className: 'btn quiet', textContent: 'Remove', k: 'remove', onclick: () => edit(g => L.equip(g, ''))})),
    item && [item.damage != null || item.armor > 0 ? el('p', {textContent: [item.damage != null && `${item.damage} damage`, item.speed != null && `${item.speed} attacks per second`, item.armor > 0 && `${item.armor} armor`, item.toughness > 0 && `${item.toughness} toughness`].filter(Boolean).join(', ')}) : null,
      item.stats.length > 0 && el('ul', {className: 'stats'}, item.stats.map(s => el('li', {className: s.v < 0 ? 'less' : '', textContent: s.text}))),
      item.text && el('p', {className: 'mut', textContent: item.text}),
      set && el('p', {className: 'small', textContent: `Part of a set: ${set.why}`})],
    g.parts && parts(p, g, edit),
    upgrades(p, g, edit, 'affixes', 'Affixes', 'affix', cat.affixes, a => a.text),
    upgrades(p, g, edit, 'gems', 'Gems', 'gem', cat.gems, gemText),
    enchants(g, edit));
}
/** What a gem does, by rarity. */
function gemText(gem) {
  return Object.fromEntries(cat.rarities.map(r => [r, gem.bonuses.flatMap(x => {
    const does = x.attrs.map(a => a.text?.[r]).filter(Boolean);
    return does.length ? [`${x.on}: ${does.join(', ')}`] : [];
  }).join('; ')]));
}
function upgrades(p, g, edit, key, heading, kind, list, texts) {
  return el('section', {}, el('div', {className: 'row'}, el('h3', {className: 'grow', textContent: heading}),
    el('button', {className: 'btn', textContent: `Add ${kind}`, k: 'add ' + kind, onclick: () => choose({
      name: `Add ${kind}: ${label(p)}`, list, rarity: true, fit: true, rank: {kind, on: p.on, n: p.n ?? 0},
      line: (x, r) => texts(x)[r] || 'No number for this rarity', done: (x, rarity) => edit(g => g[key].push({id: x.id, rarity})),
    })})),
  g[key].map((u, n) => {
    const x = by(list, u.id);
    return el('div', {className: 'up'}, el('b', {textContent: x?.name ?? u.id, attrs: {style: `color:var(--${u.rarity})`}}),
      select({ariaLabel: 'Rarity', k: `${key} ${n}`, onchange: e => edit(g => (g[key][n].rarity = e.target.value))}, cat.rarities.map(r => [r, title(r)]), u.rarity),
      el('button', {className: 'step', textContent: '×', ariaLabel: `Remove ${x?.name}`, onclick: () => edit(g => g[key].splice(n, 1))}),
      x && el('small', {textContent: texts(x)[u.rarity] || 'No number for this rarity'}));
  }));
}
function levels(value, max, name, set) {
  return el('span', {className: 'levels'},
    el('button', {className: 'step', textContent: '−', k: `less ${name}`, ariaLabel: `${name}: lower`, disabled: value <= 0, onclick: () => set(value - 1)}), el('output', {textContent: value}),
    el('button', {className: 'step', textContent: '+', k: `more ${name}`, ariaLabel: `${name}: higher`, disabled: value >= max, onclick: () => set(value + 1)}));
}
function enchants(g, edit) {
  return el('section', {}, el('div', {className: 'row'}, el('h3', {className: 'grow', textContent: 'Enchantments'}),
    el('button', {className: 'btn', textContent: 'Add enchantment', k: 'add enchantment', onclick: () => choose({
      name: 'Add enchantment', list: cat.enchants.filter(e => !g.enchants.some(x => x.id === e.id)), line: e => `Up to level ${e.max}. ${e.text}`,
      done: x => edit(g => g.enchants.push({id: x.id, level: x.max})),
    })})),
  g.enchants.map((e, n) => {
    const x = by(cat.enchants, e.id);
    return el('div', {className: 'up'}, el('b', {textContent: x?.name ?? e.id}), levels(e.level, 255, x?.name ?? e.id, v => edit(g => (v ? (g.enchants[n].level = v) : g.enchants.splice(n, 1)))),
      el('button', {className: 'step', textContent: '×', ariaLabel: `Remove ${x?.name}`, onclick: () => edit(g => g.enchants.splice(n, 1))}), x?.text && el('small', {textContent: x.text}));
  }));
}
function parts(p, g, edit) {
  const partList = ids => ids.map(id => ({id, ...cat.parts[id], text: partText(cat.parts[id])}));
  const stuff = m => `Hardness ${m.hardness ?? 0}, density ${m.density ?? 0}, flexibility ${m.flexibility ?? 0}`;
  return el('section', {}, el('div', {className: 'row', attrs: {style: 'margin-bottom:8px'}}, el('h3', {className: 'grow', textContent: 'Weapon parts'}),
    el('button', {className: 'btn', textContent: 'One material for all', k: 'material all', onclick: () => choose({
      name: 'Material for every part', list: cat.materials, fit: true, rank: {kind: 'material', on: p.on, whole: true}, line: stuff, done: m => edit(g => (g.parts = L.withMaterial(cat, g.parts, m.id))),
    })})), L.partRows(cat, g.parts).map(r => {
    const at = r.path.join('.'), base = !r.path.length;
    return el('div', {className: 'part', vars: {'--d': r.depth}}, el('span', {textContent: r.name}),
      el('button', {textContent: r.part ? cat.parts[r.part.id]?.name ?? r.part.id : 'Empty', k: `part ${at}`, title: r.part ? partText(cat.parts[r.part.id]) : '', onclick: () => choose({
        name: `Choose: ${r.name}`, list: [...(r.part && !base ? [{id: '', name: 'Nothing', text: 'Leaves this place empty.'}] : []), ...partList(base ? cat.roots : r.fits)], line: x => x.text,
        done: x => edit(g => (base ? (g.parts = L.freshPart(cat, x.id, g.parts.material)) : L.setPart(cat, g.parts, r.path, x.id))),
      })}),
      r.part ? el('button', {textContent: by(cat.materials, r.part.material)?.name ?? 'Material', k: `material ${at}`, onclick: () => choose({
        name: `Material: ${cat.parts[r.part.id]?.name}`, list: L.materialsFor(cat, r.part.id), rank: {kind: 'material', on: p.on, path: r.path}, line: stuff,
        done: m => edit(g => (L.partAt(g.parts, r.path).material = m.id)),
      })}) : el('span'));
  }), el('p', {className: 'mut small', textContent: 'A new part keeps the material when it fits. Changing the base starts the weapon over. To switch to another kind of weapon, use Modular weapons above.'}));
}
const partText = p => (p?.attrs.length ? 'Changes ' + [...new Set(p.attrs.map(a => a[0].toLowerCase()))].join(', ') : 'No stats of its own');

// ---- classes ----

function classes() {
  const c = b.classes[classAt = Math.min(classAt, Math.max(0, b.classes.length - 1))], k = c && classOf(c.id);
  const add = el('button', {className: 'btn' + (c ? '' : ' main'), textContent: 'Add a class', k: 'add class', onclick: () => choose({
    name: 'Add a class', list: cat.classes.filter(k => !b.classes.some(c => c.id === k.id)).map(k => ({...k, text: k.pitch})), line: k => [k.role, k.weapon, k.lock, k.pitch].filter(Boolean).join(' · '),
    done: k => { classAt = b.classes.length; change(b => b.classes.push({id: k.id, skills: {}, picks: [], mastery: []})); },
  })});
  const head = el('div', {className: 'tabs2'}, b.classes.map((c, n) => el('button', {className: 'btn' + (n === classAt ? ' on' : ''), k: 'class ' + c.id, attrs: {'aria-pressed': n === classAt}, onclick: () => { classAt = n; work(); }}, colored(c.id, classOf(c.id)?.name ?? c.id))), add);
  if (!k) return [head, el('p', {className: 'mut', textContent: 'A build starts with one class. Later classes cost class points and Power.'})];
  const edit = f => change(b => f(b.classes[classAt]));
  return [head,
    el('div', {className: 'row'}, el('div', {className: 'grow'}, el('h2', {}, colored(k.id, k.name), k.lock && el('span', {className: 'tag', textContent: k.lock, attrs: {style: 'margin-left:10px;vertical-align:middle'}})), el('p', {className: 'mut', textContent: `${k.role}. Weapon: ${k.weapon}. ${k.pitch}`})),
      el('button', {className: 'btn quiet', textContent: 'All to rank 5', onclick: () => edit(c => k.skills.forEach(s => (c.skills[s.name] = 5)))}),
      el('button', {className: 'btn quiet', textContent: 'Clear skills', onclick: () => edit(c => Object.assign(c, {skills: {}, picks: []}))}),
      el('button', {className: 'btn quiet', textContent: 'Remove class', onclick: () => change(b => b.classes.splice(classAt, 1))})),
    el('div', {className: 'skills'}, k.skills.map(s => skill(c, s, edit))),
    k.mastery.length > 0 && el('section', {}, el('h2', {textContent: 'Mastery', attrs: {style: 'margin-bottom:10px'}}), k.mastery.map((tier, t) => el('div', {className: 'tier'}, tier.map((m, n) =>
      el('button', {k: `mastery ${t} ${n}`, attrs: {'aria-pressed': c.mastery[t] === n + 1}, onclick: () => edit(c => L.setMastery(c, t, n + 1))}, el('b', {textContent: m.name}), el('small', {textContent: m.text})))))),
  ];
}
function skill(c, s, edit) {
  const rank = c.skills[s.name] ?? 0;
  const perks = s.perks.filter(p => !p.choice);
  return el('article', {className: 'skill' + (rank ? '' : ' off')},
    el('header', {}, icon(s.icon, 36), el('div', {}, el('b', {textContent: s.name}), el('small', {textContent: s.kind + (s.requires ? `. Needs ${s.requires}` : '')}))),
    el('div', {className: 'pips', role: 'group', ariaLabel: `${s.name}: rank ${rank} of 5`}, [1, 2, 3, 4, 5].map(r =>
      el('button', {textContent: r, className: r <= rank ? 'on' : '', k: `skill ${s.name} ${r}`, ariaLabel: `${s.name} rank ${r}`, title: s.ranks.find(t => t.startsWith(`r${r}:`))?.slice(4) ?? '', attrs: {'aria-pressed': r <= rank}, onclick: () => edit(c => L.setRank(c, s, r))}))),
    s.options.filter(([r]) => r <= rank).map(([r, names]) => el('div', {className: 'opt'}, 'Pick one:', names.map(n =>
      el('button', {className: 'chip', textContent: n, k: `pick ${s.name} ${n}`, title: s.perks.find(p => p.name === n)?.text ?? '', attrs: {'aria-pressed': c.picks.includes(`${s.name}|${n}`)}, onclick: () => edit(c => L.choose(c, s, r, n))})))),
    el('details', {}, el('summary', {textContent: 'What it does'}), el('p', {textContent: s.text}), s.ranks.map(r => el('p', {textContent: r.replace(/^r(\d):/, 'Rank $1:')})),
      perks.map(p => el('p', {}, el('b', {textContent: `${p.name} (rank ${p.rank})${p.rank <= rank ? '' : ', not reached'}: `}), p.text)),
      s.choices.filter(t => !t.startsWith('Rank ')).map(t => el('p', {textContent: t}))));
}

// ---- spells ----

function spells() {
  const lines = result?.report.spells ?? [];
  const harmless = p => result?.report.no_damage.includes(by(cat.spells, p.id)?.name);
  return [
    el('div', {className: 'row', attrs: {style: 'margin-bottom:14px'}}, el('p', {className: 'mut grow', textContent: 'The app casts what is ready, strongest first, and swings the weapon in between. Every hit of a cast counts. Lower “Hits” if part of them miss: 0.5 counts half.'}),
      el('button', {className: 'btn main', textContent: 'Add spell', k: 'add spell', onclick: () => choose({
        name: 'Add spell', list: cat.spells, filters: [['school', 'school'], ['cast', 'cast type']], rank: {kind: 'spell'},
        line: s => [title(s.school || 'no school'), s.cast, s.mana > 0 && `${s.mana} mana`, s.cooldown > 0 && `${s.cooldown} s cooldown`, s.text].filter(Boolean).join(' · '),
        done: s => change(b => b.spells.push({id: s.id, level: Math.max(1, s.max), hits: 1})),
      })})),
    ...b.spells.map((p, n) => {
      const s = by(cat.spells, p.id), line = lines.find(l => l.id === p.id), edit = f => change(b => f(b.spells[n]));
      return el('div', {className: 'spell'}, icon(s?.icon), el('div', {}, el('b', {textContent: s?.name ?? p.id}), el('small', {textContent: [title(s?.school ?? ''), s?.cast, line && `${L.short(line.cast)} per cast${line.hits > 1 ? ` in ${L.short(line.hits)} hits` : ''}, ${line.casts} casts a minute`].filter(Boolean).join(' · ')})),
        el('label', {}, 'Level', levels(p.level, 255, `${s?.name} level`, v => v && edit(p => (p.level = v)))),
        el('label', {}, 'Hits', el('input', {type: 'number', min: 0, step: 'any', value: p.hits, k: `hits ${n}`, onchange: e => edit(p => (p.hits = Math.max(0, +e.target.value || 0)))})),
        el('span', {className: 'num', textContent: line ? `${L.short(line.dps)} DPS` : harmless(p) ? 'No damage' : 'No numbers', title: line ? '' : harmless(p) ? 'This spell deals no damage itself.' : 'The damage of this spell could not be read from the pack, so it is not in the total.'}),
        el('button', {className: 'step', textContent: '×', ariaLabel: `Remove ${s?.name}`, onclick: () => change(b => b.spells.splice(n, 1))}));
    }),
    !b.spells.length && el('p', {className: 'say mut', textContent: 'No spells yet.'}),
  ].filter(Boolean);
}

// ---- passives ----

// `order` stays as it was while nodes are switched on and off, so the list does not jump.
const passive = {text: '', tree: '', mine: false, gains: null, order: null, of: ''};
function passives() {
  const has = code => b.passives.some(p => p.code === code), list = el('div', {className: 'nodes'}), small = el('div', {className: 'small-nodes'});
  const box = el('input', {type: 'search', placeholder: 'Name or effect', ariaLabel: 'Filter passives', value: passive.text, k: 'passive text', oninput: e => { passive.text = e.target.value; passive.order = passive.gains; fill(); }});
  const trees = [...new Set(cat.passives.map(p => p.tree))].sort();
  const fill = () => {
    const nodes = cat.passives.map(p => (p.id ??= p.code, p)), found = L.pick(nodes, {text: passive.text, filters: {tree: passive.tree}, sort: 'dps', gains: passive.order}).filter(p => !passive.mine || has(p.code));
    list.replaceChildren(...found.map(node));
    small.replaceChildren(...L.pick(cat.small, {text: passive.text, filters: {tree: passive.tree}}).filter(s => !passive.mine || b.small[s.id]).map(s => el('div', {}, el('span', {textContent: s.name, title: title(s.tree)}),
      levels(b.small[s.id] ?? 0, s.max, s.name, v => change(b => (v ? (b.small[s.id] = v) : delete b.small[s.id]))))));
  };
  const node = p => {
    const n = b.passives.findIndex(x => x.code === p.code), on = n >= 0;
    return el('div', {}, el('button', {className: 'node', k: 'node ' + p.code, attrs: {'aria-pressed': on}, onclick: () => change(b => (on ? b.passives.splice(n, 1) : b.passives.push({code: p.code, choice: 0})))},
      icon(p.icon, 28), el('b', {textContent: p.name}), !on && passive.gains?.[p.code] ? gainOf(passive.gains[p.code]) : el('span'),
      el('small', {textContent: `${title(p.tree)}${p.keystone ? ' keystone' : ''}, ${p.points} points`}), el('small', {textContent: p.text})),
    on && p.choices.length > 1 && select({ariaLabel: `${p.name}: option`, k: 'choice ' + p.code, attrs: {style: 'width:100%;margin-top:4px'}, onchange: e => change(b => (b.passives[n].choice = +e.target.value))}, p.choices.map((c, i) => [i, c.name]), b.passives[n].choice));
  };
  const state = JSON.stringify(b);
  if (passive.of !== state) {
    passive.of = state;
    post(API + 'rank', {build: b, place: {kind: 'passive'}}).then(r => {
      if (passive.of !== state) return;
      passive.gains = r.gains;
      passive.order ??= r.gains;
      const k = document.activeElement?.dataset?.k;
      fill();
      if (k) list.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll: true});
    }).catch(e => toast(e.message));
  }
  fill();
  return [el('div', {className: 'ctl'}, box, select({ariaLabel: 'Tree', onchange: e => { passive.tree = e.target.value; fill(); }}, [['', 'Any tree'], ...trees.map(t => [t, title(t)])], passive.tree),
    el('label', {className: 'tick'}, el('input', {type: 'checkbox', checked: passive.mine, onchange: e => { passive.mine = e.target.checked; fill(); }}), 'Only what I took')),
  el('h2', {textContent: 'Keystones and notables', attrs: {style: 'margin-bottom:4px'}}), el('p', {className: 'mut', textContent: 'Points shown are for the node alone, without the path to it.', attrs: {style: 'margin-bottom:12px'}}), list,
  el('h2', {textContent: 'Small nodes on the way', attrs: {style: 'margin:28px 0 4px'}}), el('p', {className: 'mut', textContent: 'Set how many of each you pass through.', attrs: {style: 'margin-bottom:12px'}}), small];
}

// ---- everything else ----

function more() {
  const names = el('datalist', {id: 'attributes'}, cat.attributes.map(a => el('option', {value: a}))), line = {attr: '', op: '%', v: ''};
  const OPS = [['+', 'Add'], ['%', 'Percent'], ['x', 'Multiply']];
  const add = e => {
    e.preventDefault();
    if (!line.attr.trim() || !+line.v) return toast('Write a stat and a number first.');
    change(b => b.extra.push({attr: line.attr.trim(), op: line.op, v: line.op === '+' ? +line.v : +line.v / 100}));
  };
  return [names,
    el('section', {}, el('h2', {textContent: 'Elixirs', attrs: {style: 'margin-bottom:4px'}}), el('p', {className: 'mut', textContent: 'Each one counts for the share of the time that its cooldown allows. Affix rolls also set its rarity: lowest is common, highest is ancient.', attrs: {style: 'margin-bottom:10px'}}),
      el('div', {className: 'ticks'}, cat.elixirs.map(x => el('label', {className: 'tick'}, el('input', {type: 'checkbox', k: 'elixir ' + x.id, checked: b.elixirs.includes(x.id), onchange: () => change(b => (b.elixirs = b.elixirs.includes(x.id) ? b.elixirs.filter(i => i !== x.id) : [...b.elixirs, x.id]))}), icon(x.icon, 20), x.name)))),
    el('section', {attrs: {style: 'margin-top:30px'}}, el('h2', {textContent: 'Pets', attrs: {style: 'margin-bottom:4px'}}), el('p', {className: 'mut', textContent: 'Each pet takes Spirit and attacks about once a second.', attrs: {style: 'margin-bottom:10px'}}),
      el('div', {className: 'ticks'}, cat.pets.map(p => el('label', {className: 'tick'}, el('input', {type: 'checkbox', k: 'pet ' + p.name, checked: b.stacks['Pet: ' + p.name] > 0, onchange: e => change(b => (e.target.checked ? (b.stacks['Pet: ' + p.name] = 1) : delete b.stacks['Pet: ' + p.name]))}), el('span', {}, p.name, el('small', {textContent: `${p.damage} damage, ${p.spirit} Spirit`})))))),
    el('section', {attrs: {style: 'margin-top:30px'}}, el('h2', {textContent: 'Extra stats', attrs: {style: 'margin-bottom:4px'}}), el('p', {className: 'mut', textContent: 'For anything the app does not know, such as buffs from food or friends.', attrs: {style: 'margin-bottom:10px'}}),
      b.extra.map((x, n) => el('div', {className: 'up'}, el('span', {textContent: `${x.op === '+' ? `${x.v >= 0 ? '+' : ''}${x.v}` : `${x.v >= 0 ? '+' : ''}${Math.round(x.v * 1000) / 10}%${x.op === 'x' ? ' multiplied' : ''}`} ${x.attr}`}), el('span'), el('button', {className: 'step', textContent: '×', ariaLabel: `Remove ${x.attr}`, onclick: () => change(b => b.extra.splice(n, 1))}))),
      el('form', {className: 'row', onsubmit: add, attrs: {style: 'margin-top:8px'}}, el('input', {placeholder: 'Stat, such as Attack damage', ariaLabel: 'Stat', attrs: {list: 'attributes'}, oninput: e => (line.attr = e.target.value)}),
        select({ariaLabel: 'How it counts', onchange: e => (line.op = e.target.value)}, OPS, '%'), el('input', {type: 'number', step: 'any', placeholder: 'Number', ariaLabel: 'Number', oninput: e => (line.v = e.target.value), attrs: {style: 'width:110px'}}), el('button', {className: 'btn', textContent: 'Add stat'}))),
    el('section', {attrs: {style: 'margin-top:30px'}}, el('h2', {textContent: 'Notes', attrs: {style: 'margin-bottom:10px'}}), el('textarea', {rows: 5, value: b.notes, ariaLabel: 'Notes', k: 'notes', placeholder: 'How to play it, what to get first', onchange: e => change(b => (b.notes = e.target.value))}))];
}

// ---- compare ----

function compare() {
  const pickOther = el('button', {className: 'btn', textContent: against ? 'Compare with another' : 'Choose a build', k: 'against', onclick: async () => {
    const saved = (await get(API + 'saved')).builds.filter(x => x.id !== b.id).map(x => ({id: 'saved/' + x.id, name: x.name, text: `Your build, ${L.short(x.dps)} DPS`}));
    choose({name: 'Compare with', list: [...saved, ...cat.starters.map(s => ({id: 'start/' + s.class, name: s.name, text: `${classOf(s.class)?.name} build from the guide`}))], line: x => x.text, done: async x => {
      const build = await get(API + x.id);
      against = {build, result: await post(API + 'evaluate', {...build, target: b.target})};
      work();
    }});
  }});
  if (!against || !result) return [el('p', {className: 'mut', textContent: 'See two builds side by side, against the same target.', attrs: {style: 'margin-bottom:14px'}}), pickOther];
  const [x, y] = [result, against.result];
  const row = (name, p, q, better, more = {}) => el('tr', {}, el('td', {textContent: name}), el('td', {textContent: p, className: better === 'a' ? 'plus' : '', ...more}), el('td', {textContent: q, className: better === 'b' ? 'plus' : '', ...more}));
  const num = (name, p, q) => row(name, L.short(p), L.short(q), p > q ? 'a' : q > p ? 'b' : '');
  const rating = (r, n) => r.analysis.ratings.find(k => k.name === n)?.score ?? 0;
  const list = (r, key) => r.analysis[key].slice(0, 4).join('\n') || 'Nothing stands out';
  const wear = q => [['Weapon', q.weapon], ['Offhand', q.offhand], ...ARMOR.map((n, i) => [n, q.armor[i]])].map(([n, g]) => [n, nameOf(g) || 'none']);
  const [mine, theirs] = [wear(b), wear(against.build)];
  return [el('div', {className: 'row', attrs: {style: 'margin-bottom:14px'}}, pickOther),
    el('table', {}, el('thead', {}, el('tr', {}, el('th'), el('th', {textContent: b.name}), el('th', {textContent: against.build.name}))), el('tbody', {},
      num('DPS', x.report.dps, y.report.dps), num('Burst, first 10 s', x.report.burst, y.report.burst), num('On all targets', x.report.total, y.report.total),
      x.analysis.ratings.map(r => num(`${r.name} (0 to 5)`, r.score, rating(y, r.name))),
      row('Classes', ...[b, against.build].map(q => q.classes.map(c => classOf(c.id)?.name).join(', ') || 'none')), row('Class points', x.cost.total, y.cost.total),
      mine.filter(([, n], i) => n !== theirs[i][1]).map(([n, name]) => row(n, name, theirs.find(t => t[0] === n)[1])),
      row('Good at', list(x, 'strengths'), list(y, 'strengths')), row('Watch out for', list(x, 'weaknesses'), list(y, 'weaknesses')),
      L.statDiff(x.report, y.report).map(d => row(d.name, d.a, d.b, d.better))))];
}

// ---- results ----

// Folds of the panel that the player opened; the panel is made anew after every change.
let scrolled = 0;
const opened = new Set(), folded = e => opened[e.target.open ? 'add' : 'delete'](e.target.dataset.k);
function results() {
  const box = root.querySelector('.results'), top = root.querySelector('.bar .dps');
  if (!box) return;
  const k = box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  if (!result) return box.replaceChildren(el('p', {className: 'mut', textContent: 'Working it out…'}));
  const {report: r, analysis: a, warnings, cost} = result;
  top.textContent = `${L.short(r.dps)} DPS`;
  const fold = (id, name, ...kids) => el('details', {k: id, open: opened.has(id), ontoggle: folded}, el('summary', {textContent: name}), kids);
  const preset = cat.targets.findIndex(t => t.name === b.target.name && t.health === b.target.health && t.armor === b.target.armor && t.count === b.target.count);
  const field = (name, key, min) => el('label', {className: 'mut small'}, name, el('input', {type: 'number', min, value: b.target[key], k: 'target ' + key, attrs: {style: 'width:100%'}, onchange: e => change(b => (b.target = {...b.target, name: 'Custom target', [key]: Math.max(min, +e.target.value || 0)}))}));
  const numbers = L.numberRows(r.stacks, b.stacks);
  const number = s => el('label', {className: 'row', attrs: {style: 'padding:3px 0'}}, el('span', {className: 'grow'}, s.label, s.back != null && el('button', {className: 'link small', title: 'Go back to the average', k: 'back ' + s.name, textContent: `average ${s.back}`, onclick: e => (e.preventDefault(), change(b => delete b.stacks[s.name]))})),
    el('input', {type: 'number', min: 0, step: 'any', value: s.value, k: 'stack ' + s.name, attrs: {style: 'width:84px'}, onchange: e => change(b => (e.target.value === '' ? delete b.stacks[s.name] : (b.stacks[s.name] = Math.max(0, +e.target.value || 0))))}));
  const heading = t => el('h3', {textContent: t}), caution = w => el('li', {}, el('b', {textContent: w.place + ': '}), w.text);
  box.replaceChildren(...[
    el('div', {className: 'big'}, L.short(r.dps), el('small', {textContent: 'DPS'})),
    el('p', {className: 'mut small', textContent: `${L.short(r.burst)} in the first 10 s${b.target.count > 1 ? `, ${L.short(r.total)} on the whole group` : ''}`}),
    lastDps && L.gain(lastDps) !== '0' ? el('p', {className: 'small ' + (lastDps > 0 ? 'plus' : 'minus'), textContent: `${L.gain(lastDps)} from the last change`}) : null,
    el('section', {}, el('label', {className: 'mut small'}, 'Target', select({k: 'target', attrs: {style: 'width:100%'}, onchange: e => change(b => (b.target = e.target.value < 0 ? {...b.target, name: 'Custom target'} : {...cat.targets[e.target.value]}))}, [...cat.targets.map((t, n) => [n, t.name + (t.armor ? `, ${t.armor} armor` : '')]), [-1, 'Custom target']], preset)),
      preset < 0 && el('div', {attrs: {style: 'display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:6px'}}, field('Health', 'health', 0), field('Armor', 'armor', 0), field('How many', 'count', 1))),
    warnings.length > 0 && el('section', {}, heading('Check these'), el('ul', {className: 'warn'}, warnings.slice(0, 4).map(caution), warnings.length > 4 && el('details', {k: 'warnings', open: opened.has('warnings'), ontoggle: folded}, el('summary', {textContent: `${warnings.length - 4} more`}), warnings.slice(4).map(caution)))),
    r.parts.length > 0 && el('section', {}, heading('Damage from'), el('div', {className: 'bars'}, r.parts.slice(0, 6).map(p => el('div', {title: p.detail}, el('div', {className: 'lab'}, el('span', {textContent: p.name}), el('span', {className: 'num mut', textContent: `${L.short(p.dps)}, ${Math.round(p.share * 100)}%`})), el('div', {className: 'track'}, el('i', {attrs: {style: `width:${p.share * 100}%`}}))))),
      el('p', {className: 'mut small', attrs: {style: 'margin-top:8px'}, textContent: r.weapon.hit > 0 ? `${r.weapon.name}: ${L.short(r.weapon.hit)} per hit, ${L.short(r.weapon.rate)} hits a second, ${Math.round(r.weapon.crit_chance * 1000) / 10}% critical chance for ${Math.round(r.weapon.crit_damage * 100)}% damage.` : ''})),
    (r.situations.length > 0 || r.stacks.length > 0) && el('section', {}, heading('Count as active'), numbers.count.map(number),
      r.situations.map(s => el('label', {className: 'tick', title: s.from.join(', ')}, el('input', {type: 'checkbox', checked: s.on, k: 'on ' + s.name, onchange: e => change(b => (b.switches = L.switchTo(b.switches, s.name, e.target.checked)))}), el('span', {}, s.name, !s.from.every(f => s.name.startsWith(f)) && el('small', {textContent: s.from.slice(0, 2).join(', ') + (s.from.length > 2 ? ` and ${s.from.length - 2} more` : '')})))),
      numbers.rate.length > 0 && fold('rates', `How often things happen (${numbers.rate.length})`, el('p', {className: 'mut small', textContent: 'These depend on the fight, so they count as zero until you set them.'}), numbers.rate.map(number)),
      numbers.average.length > 0 && fold('averages', `Average stacks (${numbers.average.length})`, el('p', {className: 'mut small', textContent: 'Worked out from chance, hits per second, duration and cooldown. Change one to try another number.'}), numbers.average.map(number))),
    el('section', {}, heading('Ratings'), a.ratings.map(x => el('div', {className: 'meter', title: x.why}, el('span', {textContent: x.name}), el('div', {className: 'track'}, el('i', {attrs: {style: `width:${x.score * 20}%`}})), el('span', {className: 'num mut', textContent: x.score})))),
    a.strengths.length > 0 && el('section', {}, heading('Good at'), el('ul', {className: 'pm good small'}, a.strengths.map(t => el('li', {textContent: t})))),
    a.weaknesses.length > 0 && el('section', {}, heading('Watch out for'), el('ul', {className: 'pm bad small'}, a.weaknesses.map(t => el('li', {textContent: t})))),
    a.synergies.length > 0 && el('section', {}, heading('Skills that feed each other'), a.synergies.map(s => el('p', {className: 'small', attrs: {style: 'margin-bottom:6px'}}, el('b', {textContent: s.name + '. '}), el('span', {className: 'mut', textContent: `Started by ${s.makers.join(', ')}. Used by ${s.users.join(', ')}.`})))),
    el('section', {}, heading('Cost'), el('p', {className: 'mut small', textContent: `${cost.total} class points (${cost.skills} for skills, ${cost.classes} for classes), ${cost.power} Power, ${cost.passives} passive points.`})),
    el('section', {}, heading('How to count'), el('label', {className: 'tick'}, el('input', {type: 'checkbox', checked: b.exploits, k: 'exploits', onchange: e => change(b => (b.exploits = e.target.checked))}), el('span', {}, 'Exploits', el('small', {textContent: 'Removes the limits on stacks, mana and copied gems. The export says so.'}))),
      el('label', {className: 'mut small'}, 'Affix rolls', select({k: 'roll', attrs: {style: 'width:100%'}, onchange: e => change(b => (b.roll = e.target.value))}, [['low', 'Lowest'], ['middle', 'Middle'], ['high', 'Highest']], b.roll))),
    el('section', {className: 'statlist'}, heading('Stats'), r.stats.map(s => el('details', {k: 'stat ' + s.name, open: opened.has('stat ' + s.name), ontoggle: folded}, el('summary', {}, el('span', {textContent: s.name}), el('span', {textContent: s.text})), el('ul', {}, s.sources.length ? s.sources.map(x => el('li', {}, el('span', {textContent: x.from}), el('span', {textContent: x.text}))) : el('li', {textContent: 'Base value'}))))),
    el('section', {}, r.uncounted.length > 0 && fold('uncounted', `Not counted (${r.uncounted.length})`, el('ul', {className: 'plain'}, r.uncounted.map(t => el('li', {textContent: t})))),
      r.no_damage.length > 0 && fold('harmless', `Deals no damage itself (${r.no_damage.length})`, el('ul', {className: 'plain'}, r.no_damage.map(t => el('li', {textContent: t})))),
      fold('notes', 'How the number is made', el('ul', {className: 'plain'}, r.notes.map(t => el('li', {textContent: t}))))),
  ].filter(Boolean));
  box.scrollTop = scrolled;
  box.onscroll = () => (scrolled = box.querySelector('details') ? box.scrollTop : scrolled);
  if (k) box.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll: true});
}

// ---- builds, import, export ----

export async function builds() {
  await load();
  flush();
  const body = el('div', {className: 'body'}), win = dialog('Builds', body);
  const go = async url => { win.close(); await start(API + url); };
  let note = '';
  function download() {
    const day = new Date().toISOString().slice(0, 10), link = el('a', {href: URL.createObjectURL(new Blob([own.backup()], {type: 'application/json'})), download: `superior-builds-${day}.json`});
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  async function load_backup(file) {
    const many = (n, rest) => `${n} build${n === 1 ? '' : 's'} ${rest}`;
    try {
      const {added, known, skipped} = await own.restore(await file.text());
      note = [many(added, 'added'), known && many(known, 'you already had'), skipped && many(skipped, 'could not be read')].filter(Boolean).join(', ') + '.';
    } catch (e) {
      note = e.message;
    }
    fill();
  }
  async function fill() {
    const {builds, message} = await get(API + 'saved');
    const act = async (what, id) => {
      try {
        await what(id);
      } catch (e) {
        toast(e.message);
      }
      fill();
    };
    const pick = el('input', {type: 'file', accept: '.json,application/json', hidden: true, onchange: () => pick.files[0] && load_backup(pick.files[0])});
    body.replaceChildren(...[(note || message) && el('p', {className: 'say', role: 'status', textContent: note || message}),
      el('div', {className: 'row tools'}, el('button', {className: 'btn main', textContent: 'New build', onclick: () => go('new')}), el('span', {className: 'grow'}),
        el('button', {className: 'btn', textContent: 'Download backup', disabled: !builds.length, onclick: download}), el('button', {className: 'btn', textContent: 'Load backup', onclick: () => pick.click()}), pick),
      el('p', {className: 'mut small', textContent: 'Builds are saved in this browser only. Clearing its data deletes them, and Safari may do so after a week without a visit, so download a backup now and then. Load backup also reads builds.json from the desktop app.'}),
      ...builds.map(x => el('div', {className: 'saved'}, el('button', {className: 'open', onclick: () => go('saved/' + x.id)}, el('b', {textContent: x.name + (x.id === b?.id ? ' (open)' : '')}), el('small', {textContent: x.failed ? 'The damage of this build could not be worked out.' : `${L.short(x.dps)} DPS on ${x.target}. ${x.classes.map(c => classOf(c)?.name).join(', ') || 'No classes'}`})),
          el('button', {className: 'btn quiet', textContent: 'Copy', onclick: () => act(own.copy, x.id)}), deleter(() => act(remove, x.id)))),
      el('h3', {textContent: 'Start from a class build', attrs: {style: 'margin:22px 0 8px'}}),
      ...cat.starters.map(s => el('div', {className: 'saved'}, el('button', {className: 'open', onclick: () => go('start/' + s.class)}, el('b', {textContent: s.name}), el('small', {}, colored(s.class, classOf(s.class)?.name), `. ${s.role}`)))),
    ].filter(Boolean));
  }
  fill().catch(e => toast(e.message));
}
async function exporting() {
  try {
    const x = await post(API + 'export', b);
    const button = (text, name, main) => {
      const e = el('button', {className: main ? 'btn main' : 'btn', textContent: name});
      e.onclick = () => copy(text, e);
      return e;
    };
    dialog('Export', el('div', {className: 'body'},
      el('p', {className: 'mut', textContent: x.parts.length > 1 ? `Discord allows 2,000 characters per message, so this is ${x.parts.length} messages. Paste them in order.` : 'Paste this in Discord.'}),
      x.parts.map((t, n) => el('section', {attrs: {style: 'margin-top:14px'}}, el('div', {className: 'row', attrs: {style: 'margin-bottom:6px'}}, el('h3', {className: 'grow', textContent: x.parts.length > 1 ? `Message ${n + 1}` : 'Message'}), button(t, x.parts.length > 1 ? `Copy message ${n + 1}` : 'Copy', true)), el('textarea', {readOnly: true, rows: 9, value: t, ariaLabel: `Message ${n + 1}`}))),
      el('section', {attrs: {style: 'margin-top:18px'}}, el('div', {className: 'row'}, el('p', {className: 'mut grow', textContent: 'Anyone with this app can open the build from the import code alone.'}), button(x.code, 'Copy code')))));
  } catch (e) {
    toast(e.message);
  }
}
function importing() {
  const text = el('textarea', {rows: 8, placeholder: 'SB1-…', ariaLabel: 'Build code'}), say = el('p', {className: 'say', hidden: true});
  const win = dialog('Import', el('div', {className: 'body'}, el('p', {className: 'mut', textContent: 'Paste a build code or the whole Discord message. It opens as a new build.', attrs: {style: 'margin-bottom:10px'}}), text,
    el('div', {className: 'row', attrs: {style: 'margin:12px 0'}}, el('button', {className: 'btn main', textContent: 'Open build', onclick: async () => {
      try {
        const {build, skipped} = await post(API + 'import', {text: text.value});
        win.close();
        use(build);
        change(() => {});
        if (skipped.length) dialog('Some things were left out', el('div', {className: 'body'}, el('ul', {className: 'plain'}, skipped.map(s => el('li', {textContent: s})))));
      } catch (e) {
        say.hidden = false;
        say.textContent = e.message;
      }
    }})), say));
  text.focus();
}

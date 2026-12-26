// Small helpers shared by every screen.
import {ask} from './engine.js';
import {summaries} from './logic.js';
import {picture} from './pictures.js';
import {saves, readBackup} from './saves.js';

/** Makes an element. `k` names it, so focus can return to it after a redraw. Empty children are left out. */
export function el(tag, {k, vars, attrs, ...props} = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  if (k) e.dataset.k = k;
  for (const [n, v] of Object.entries(vars ?? {})) e.style.setProperty(n, v);
  for (const [n, v] of Object.entries(attrs ?? {})) if (v != null && (v !== false || n.startsWith('aria-'))) e.setAttribute(n, v);
  e.append(...kids.flat(Infinity).filter(x => x || x === 0));
  return e;
}

const mine = saves(localStorage), BUILDER = '/api/builder/';
/** Small lists that the site keeps as files, so the menu and tables work before the engine is loaded. */
async function file(name) {
  const r = await fetch(`/data/${name}.json`);
  if (!r.ok) throw Error(`The site answered with ${r.status}.`);
  return r.json();
}
/** Site settings, such as hidden guide builds. */
export const settings = () => fetch('/settings.json', {cache: 'no-cache'}).then(r => (r.ok ? r.json() : null)).catch(() => null);
/** Everything the page needs to know: saved builds, lists from the site, and answers from the engine. */
export async function get(url) {
  if (url === BUILDER + 'saved') return saved();
  if (url.startsWith(BUILDER + 'saved/')) return (await post(BUILDER + 'tidy', {builds: [mine.get(url.slice(BUILDER.length + 6))]})).builds[0];
  if (url.startsWith(BUILDER) || url.startsWith('/api/search')) return ask('GET', url);
  return file(url.slice('/api/'.length).replaceAll('/', '-'));
}
export const post = (url, body) => ask('POST', url, body);
async function saved() {
  const all = mine.list();
  if (!all.length) return {builds: [], message: mine.message()};
  const builds = await summaries(all, async builds => (await post(BUILDER + 'summary', {builds})).builds);
  for (const b of builds) if (b.damaged) mine.setAside(b.id);
  return {builds: builds.filter(b => !b.damaged), message: mine.message()};
}
/** Adds the builds of a backup file to the saved ones. */
async function restore(text) {
  const {builds, skipped} = await post(BUILDER + 'tidy', {builds: readBackup(text)});
  return {...mine.add(builds), skipped};
}
export const own = {save: mine.save, copy: mine.copy, remove: mine.remove, backup: mine.backup, any: () => mine.list().length > 0, restore};

export async function copy(text, button) {
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = el('textarea', {value: text});
    (document.querySelector('dialog[open]') ?? document.body).append(area);
    area.select();
    ok = document.execCommand('copy');
    area.remove();
  }
  const label = button.textContent;
  button.textContent = ok ? 'Copied' : 'Copy failed';
  setTimeout(() => (button.textContent = label), 1200);
}

const drawn = (img, n) => (picture(img, n), img);
export const icon = (n, size = 32) =>
  Number.isInteger(n)
    ? drawn(el('img', {className: 'pic', alt: '', width: size, height: size}), n)
    : el('span', {className: 'pic none', attrs: {style: `width:${size}px;height:${size}px`, 'aria-hidden': 'true'}});

export function select(props, options, value) {
  const s = el('select', props, options.map(o => {
    const [v, label] = Array.isArray(o) ? o : [o, o];
    return el('option', {value: v, textContent: label});
  }));
  s.value = value;
  return s;
}

/** A dialog that closes with Escape, its button, or a click beside it. */
export function dialog(title, ...kids) {
  const close = el('button', {className: 'x', textContent: 'Close', onclick: () => box.close()});
  const box = el('dialog', {attrs: {'aria-label': title}}, el('header', {}, el('h2', {textContent: title}), close), ...kids);
  box.addEventListener('close', () => box.remove());
  box.addEventListener('mousedown', e => e.target === box && box.close());
  document.body.append(box);
  box.showModal();
  return box;
}

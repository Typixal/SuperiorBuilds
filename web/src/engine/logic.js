// What the builder does to a build, without any drawing. Tested by tests/engine.

export const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[‘’]/g, "'").toLowerCase();

const trim = s => s.replace(/\.0$/, '');
/** A number the way a player would write it: 7.5, 312, 12.3k, 1.2M. */
export function short(v) {
  if (!Number.isFinite(v)) return '?';
  const a = Math.abs(v);
  if (a >= 999950) return trim((v / 1e6).toFixed(1)) + 'M';
  if (a >= 9999.5) return trim((v / 1e3).toFixed(1)) + 'k';
  return a >= 99.95 ? v.toFixed(0) : trim(v.toFixed(1));
}
export const gain = v => (!Number.isFinite(v) ? '?' : Math.abs(v) < 0.05 ? '0' : (v > 0 ? '+' : '') + short(v));

/** Name, classes and damage of every build. `ask` works out a list of them. If that fails, each is tried alone,
 *  so that one the engine cannot work out can still be seen and deleted. */
export async function summaries(all, ask) {
  try {
    return await ask(all);
  } catch {}
  const rows = [];
  for (const b of all) rows.push(...await ask([b]).catch(() => [{id: b.id, name: b.name, classes: [], dps: null, failed: true}]));
  return rows;
}

const texts = new WeakMap();
const textOf = x => {
  if (!texts.has(x)) texts.set(x, fold([x.name, x.kind, x.role, x.school, x.mod, x.text, ...(x.stats ?? []).map(s => s.text ?? s.attr)].filter(t => typeof t === 'string').join(' ')));
  return texts.get(x);
};
/** The choices that match, best first. */
export function pick(list, {text = '', filters = {}, gains = null, sort = 'name'} = {}) {
  const words = fold(text.trim()).split(/\s+/).filter(Boolean);
  const wanted = Object.entries(filters).filter(([, v]) => v);
  const hits = list.filter(x => wanted.every(([k, v]) => x[k] === v) && words.every(w => textOf(x).includes(w)));
  const named = new Map(hits.map(x => [x, words.length > 0 && words.every(w => fold(x.name).includes(w))]));
  const g = x => gains?.[x.id] ?? -Infinity;
  return hits.sort((a, b) => named.get(b) - named.get(a) || (sort === 'dps' && gains && g(b) - g(a)) || a.name.localeCompare(b.name));
}

/** `place` is {on: 'weapon' | 'offhand' | 'armor' | 'curio', n}. */
export function gearAt(b, {on, n}) {
  return on === 'armor' ? b.armor[n] : on === 'curio' ? b.curios[n]?.gear : b[on];
}
export function equip(gear, item) {
  gear.item = item;
  gear.parts = null;
}
export function equipParts(gear, parts) {
  gear.item = '';
  gear.parts = parts;
}

export function slotGroups(b, defaults) {
  const kinds = [...new Set([...Object.keys(defaults), ...b.curios.map(c => c.slot)])].sort();
  return kinds.map(slot => ({slot, at: b.curios.flatMap((c, n) => (c.slot === slot ? [n] : [])), normal: defaults[slot] ?? 0}));
}
const EMPTY = () => ({item: '', parts: null, affixes: [], gems: [], enchants: []});
export function addSlot(b, slot) {
  const last = b.curios.findLastIndex(c => c.slot === slot);
  b.curios.splice(last < 0 ? b.curios.length : last + 1, 0, {slot, gear: EMPTY()});
}
/** Takes the one at `at`, otherwise an empty slot if there is one, or the last. */
export function removeSlot(b, slot, at = -1) {
  let n = b.curios[at]?.slot === slot ? at : b.curios.findLastIndex(c => c.slot === slot && !c.gear.item);
  if (n < 0) n = b.curios.findLastIndex(c => c.slot === slot);
  if (n >= 0) b.curios.splice(n, 1);
}

/** Pressing the rank a skill already has takes one off. */
export function setRank(c, skill, rank) {
  const now = c.skills[skill.name] ?? 0;
  const next = rank === now ? rank - 1 : rank;
  if (next > 0) c.skills[skill.name] = next;
  else delete c.skills[skill.name];
  const lost = new Set(skill.options.filter(([r]) => r > next).flatMap(([, names]) => names.map(n => `${skill.name}|${n}`)));
  c.picks = c.picks.filter(p => !lost.has(p));
}
export function choose(c, skill, rank, name) {
  const id = n => `${skill.name}|${n}`;
  const group = new Set(skill.options.filter(([r]) => r === rank).flatMap(([, names]) => names.map(id)));
  const had = c.picks.includes(id(name));
  c.picks = c.picks.filter(p => !group.has(p));
  if (!had) c.picks.push(id(name));
  c.picks.sort();
}
/** `option` is 1 or 2; 0 in the list means nothing chosen. */
export function setMastery(c, tier, option) {
  while (c.mastery.length <= tier) c.mastery.push(0);
  c.mastery[tier] = c.mastery[tier] === option ? 0 : option;
}

export function materialsFor(cat, part) {
  const fits = cat.parts[part]?.materials ?? [];
  return cat.materials.filter(m => !fits.length || fits.includes(m.id) || m.groups.some(g => fits.includes(g)));
}
/** A part in the wanted material, or in the first that fits. */
export function freshPart(cat, id, material) {
  const fit = materialsFor(cat, id);
  const best = [material, 'diamond', 'iron', 'string', 'leather', 'oak'].map(w => fit.find(m => m.id === w)).find(Boolean) ?? fit[0];
  return {id, material: best?.id ?? '', slots: {}};
}
/** The same weapon with this material on every part that can take it. */
export function withMaterial(cat, whole, material) {
  const fits = materialsFor(cat, whole.id).some(m => m.id === material);
  return {...whole, material: fits ? material : whole.material, slots: Object.fromEntries(Object.entries(whole.slots).map(([key, p]) => [key, withMaterial(cat, p, material)]))};
}
/** Modular weapons by kind, with those of the given classes first. */
export function weaponGroups(list, classes) {
  const mine = w => w.classes.some(c => classes.includes(c));
  const names = [...new Set(list.map(w => w.group))];
  return [{name: 'For your classes', list: list.filter(mine)}, ...names.map(name => ({name, list: list.filter(w => w.group === name && !mine(w))}))].filter(g => g.list.length);
}
// The part a weapon is named after.
export const isMainPart = id => /blade|axe|barrel|bow_arms|stock|cutlass|handheld_(?!handle)|shuriken|staff$|tool_(?!adapter)|body/.test(id);
export const partAt = (p, path) => path.reduce((p, key) => p?.slots[key], p);
export function setPart(cat, whole, path, id) {
  const parent = partAt(whole, path.slice(0, -1)), key = path.at(-1);
  if (id) parent.slots[key] = freshPart(cat, id, parent.slots[key]?.material ?? parent.material);
  else delete parent.slots[key];
}
/** Every place of a modular weapon in order, filled or not. */
export function partRows(cat, whole) {
  const rows = [{name: 'Base', path: [], depth: 0, part: whole, fits: []}];
  const walk = (part, path) => {
    for (const s of cat.parts[part.id]?.slots ?? []) {
      const at = [...path, s.key], child = part.slots[s.key];
      rows.push({name: s.name, path: at, depth: at.length, part: child, fits: s.fits.filter(f => cat.parts[f])});
      if (child) walk(child, at);
    }
  };
  walk(whole, []);
  return rows;
}

/** Keeps the last `max` states for undo. */
export function history(max = 100) {
  let all = [], at = -1;
  return {
    add(s) {
      if (all[at] === s) return;
      all = [...all.slice(0, at + 1), s].slice(-max);
      at = all.length - 1;
    },
    undo: () => (at > 0 ? all[--at] : undefined),
    redo: () => (at < all.length - 1 ? all[++at] : undefined),
    can: () => [at > 0, at < all.length - 1],
  };
}

/** Stats that differ between two reports. */
export function statDiff(a, b) {
  const of = r => new Map(r.stats.map(s => [s.name, s]));
  const [x, y] = [of(a), of(b)];
  return [...new Set([...x.keys(), ...y.keys()])].flatMap(name => {
    const [p, q] = [x.get(name), y.get(name)];
    if (p?.text === q?.text) return [];
    const [v, w] = [p?.value ?? 0, q?.value ?? 0];
    return [{name, a: p?.text ?? 'none', b: q?.text ?? 'none', better: v > w ? 'a' : w > v ? 'b' : ''}];
  });
}

// Numbers of the calculation that the player can set, by kind. `back` is the average a changed one had.
export function numberRows(stacks, set) {
  const round = v => Math.round(v * 100) / 100, out = {count: [], rate: [], average: []};
  for (const s of stacks) {
    const own = s.name in set;
    out[s.kind].push({name: s.name, label: s.name.replace(/^Average /, ''), value: round(s.value), set: own, back: own && s.average != null ? round(s.average) : null});
  }
  return out;
}

// Older builds may hold two conditions in one switch.
export function switchTo(list, name, on) {
  if (on) return [...list, name];
  const same = x => fold(x) === fold(name);
  return list.flatMap(x => (!same(x) && x.split(', ').some(same) ? x.split(', ') : [x])).filter(x => !same(x));
}

/** Whether the site's settings let a guide build be seen. `hideGuideBuilds` is true for all of them, or a list of names
 *  such as "beam-epic" or just "beam". Settings that cannot be read hide them, since a slip must not bring back what was hidden. */
export function guideShown(settings, id) {
  const hide = settings?.hideGuideBuilds;
  if (hide === false) return true;
  return Array.isArray(hide) && !hide.some(h => { const name = String(h).trim().toLowerCase(); return id === name || id.startsWith(name + '-'); });
}

const GUIDES = ['max-damage', 'max-spell'];
/** Whether the site's settings let a page be seen. `hideGuidePages` is true for both damage guides, or a list of page names. */
export function pageShown(settings, url) {
  const name = url.match(/^\/pages\/([\w-]+)\.html/)?.[1], hide = settings ? settings.hideGuidePages ?? false : true;
  if (!name || hide === false) return true;
  return !(Array.isArray(hide) ? hide.map(h => String(h).trim().toLowerCase()) : GUIDES).includes(name);
}

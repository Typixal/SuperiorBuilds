// Weapons made of parts: their shape, the places for parts in them, and what each part does.
import {freshPart, materialsFor, partAt, partRows, withMaterial} from '../engine/logic.js';
import type {Catalog, Material, Part, Weapon} from '../engine/types';

type Row = {name: string; path: string[]; part?: Part; fits: string[]};
const rowsOf = (catalog: Catalog, whole: Part): Row[] => partRows(catalog, whole);
const materialOf = (catalog: Catalog, id: string): Material | undefined => catalog.materials.find(m => m.id === id);

// The shape

const FLINTLOCK = 'modular:flintlock', MUZZLELOADER = 'firearm_body_muzzleloader';
const isFlintlock = (whole: Part) => Object.values(whole.slots).map(p => p.id).filter(id => id === 'firearm_barrel_short' || id === 'firearm_stock_quickdraw').length === 2;
/** What a weapon is, and the way to the part that makes it so. That part has the id of the shape. Only the Flintlock has none: it is a
 *  muzzleloader with a short barrel and a quickdraw grip. */
export function shapeOf(catalog: Catalog, whole: Part): {weapon: Weapon; path: string[]; part: Part} | undefined {
  for (const {part, path} of rowsOf(catalog, whole)) {
    if (!part) continue;
    const id = part.id === MUZZLELOADER && isFlintlock(whole) ? FLINTLOCK : `modular:${part.id}`, weapon = catalog.weapons.find(w => w.id === id);
    if (weapon) return {weapon, path, part};
  }
  return undefined;
}
/** What the weapon is said to be made of. */
export const mainMaterial = (catalog: Catalog, whole: Part): string => (shapeOf(catalog, whole)?.part ?? whole).material;

/** Such as "Diamond War Sickle". */
export function partsName(catalog: Catalog, whole: Part): string {
  const shape = shapeOf(catalog, whole);
  return `${materialOf(catalog, mainMaterial(catalog, whole))?.name.trim() ?? ''} ${shape?.weapon.name ?? catalog.parts[whole.id]?.name ?? whole.id}`.trim();
}
export const partsIcon = (catalog: Catalog, whole: Part) => materialOf(catalog, mainMaterial(catalog, whole))?.icon ?? null;

// The places

export type PlaceIn = {name: string; path: string[]; part?: Part; /** The parts that fit. */ options: string[]; /** Whether the weapon would not work without a part here. */ needed: boolean};
const NEEDED = /string|stave|barrel|magazine|blade|stock/i;
/** "Sword guard" as "Guard", and "Staff Butt Slot" as "Staff butt". */
const placeName = (name: string) => name === 'Sword guard' ? 'Guard' : name.replace(/ slot$/i, '').toLowerCase().replace(/^./, c => c.toUpperCase());

/** The places of a weapon where the player can choose: all but the base and the part that makes the shape. */
export function placesIn(catalog: Catalog, whole: Part): PlaceIn[] {
  const shape = shapeOf(catalog, whole)?.path ?? [];
  return rowsOf(catalog, whole).filter(({path}) => path.length && path.join() !== shape.join()).map(({name, path, part, fits}) => {
    // A guard lies between the base and the blade, so it has to hold what is on it.
    const holds = path.length < shape.length && path.every((key, n) => key === shape[n]) ? part?.slots[shape[path.length]!]?.id : undefined;
    return {name: placeName(name), path, part, options: holds ? fits.filter(id => catalog.parts[id]!.slots.some(s => s.fits.includes(holds))) : fits, needed: !!holds || NEEDED.test(name)};
  });
}
/** The base and the part that makes the shape. There is no other part for them, but they can be of another material. */
export function fixedIn(catalog: Catalog, whole: Part): PlaceIn[] {
  const shape = shapeOf(catalog, whole)?.path ?? [];
  return rowsOf(catalog, whole).filter(({path}) => !path.length || path.join() === shape.join()).map(({path, part}) => ({name: partName(catalog, part!.id), path, part, options: [], needed: true}));
}
export const partName = (catalog: Catalog, id: string) => catalog.parts[id]?.name ?? id;
/** The names of the parts that the player can choose, with the base only if it is not the usual one of this shape. */
export function extrasOf(catalog: Catalog, whole: Part): string[] {
  const shape = shapeOf(catalog, whole), own = shape?.path.length && shape.weapon.part.id !== whole.id;
  return [...(own ? [whole.id] : []), ...placesIn(catalog, whole).flatMap(({part}) => part ? [part.id] : [])].map(id => partName(catalog, id));
}

/** The weapon on another base, such as a long handle. Parts that the new one cannot hold go, such as a grip of another length. */
export function withBase(catalog: Catalog, whole: Part, id: string): Part {
  const holds = ([key, part]: [string, Part]) => catalog.parts[id]?.slots.some(s => s.key === key && s.fits.includes(part.id));
  return {...freshPart(catalog, id, whole.material), slots: structuredClone(Object.fromEntries(Object.entries(whole.slots).filter(holds)))};
}
/** The bases that leave a weapon its shape, with its own. None where the base itself is the shape. */
export function basesFor(catalog: Catalog, whole: Part): string[] {
  const shape = shapeOf(catalog, whole);
  if (!shape?.path.length) return [];
  return catalog.roots.filter(id => shapeOf(catalog, withBase(catalog, whole, id))?.weapon === shape.weapon);
}

// Changes. Each gives a new weapon.

/** The weapon with another part in a place, or with none. The part keeps the material of the one before it, and what lies on that one if it fits. */
export function withPart(catalog: Catalog, whole: Part, {path, part}: Pick<PlaceIn, 'path' | 'part'>, id: string | null, material = part?.material ?? mainMaterial(catalog, whole)): Part {
  const next = structuredClone(whole), parent: Part = partAt(next, path.slice(0, -1)), key = path.at(-1)!;
  if (!id) {
    delete parent.slots[key];
    return next;
  }
  const fresh: Part = freshPart(catalog, id, material);
  for (const child of Object.values(part?.slots ?? {})) {
    const slot = catalog.parts[id]!.slots.find(s => s.fits.includes(child.id) && !fresh.slots[s.key]);
    if (slot) fresh.slots[slot.key] = structuredClone(child);
  }
  parent.slots[key] = fresh;
  return next;
}
/** The weapon with one part of another material. */
export function withStuff(whole: Part, path: string[], material: string): Part {
  const next = structuredClone(whole);
  (partAt(next, path) as Part).material = material;
  return next;
}
export const freshWeapon = (catalog: Catalog, weapon: Weapon, material: string): Part => withMaterial(catalog, weapon.part, material);
/** The parts that differ from the standard weapon of this shape and material, with their own material if they have one. */
export function specialsOf(catalog: Catalog, whole: Part): string[] {
  const shape = shapeOf(catalog, whole), usual = shape && freshWeapon(catalog, shape.weapon, shape.part.material);
  return rowsOf(catalog, whole).flatMap(({part, path}) => {
    const old = usual && partAt(usual, path) as Part | undefined, own = part && old && part.material !== old.material;
    return !part || (old?.id === part.id && !own) ? [] : [`${own ? `${materialOf(catalog, part.material)?.name.trim() ?? ''} ` : ''}${partName(catalog, part.id)}`.trim()];
  });
}

/** The weapon in another shape. It keeps the material, and each part that the player chose and that the new shape also takes. */
export function reshape(catalog: Catalog, weapon: Weapon, old: Part): Part {
  const shape = shapeOf(catalog, old), usual = shape && placesIn(catalog, shape.weapon.part);
  // A whip is made of string, but its base still knows the material from before.
  const fresh: Part = withMaterial(catalog, freshWeapon(catalog, weapon, old.material), mainMaterial(catalog, old));
  // A base that the player made of something else stays so, but not where it gives the weapon its name.
  const main = mainMaterial(catalog, old), takes = (id: string, material: string) => materialsFor(catalog, id).some((m: Material) => m.id === material);
  if (shape?.path.length && old.material !== main && takes(old.id, main) && shapeOf(catalog, fresh)?.path.length && takes(fresh.id, old.material)) fresh.material = old.material;
  let next = fresh;
  for (const {name, part} of placesIn(catalog, old)) {
    const place = part && placesIn(catalog, next).find(p => p.name === name);
    // The usual parts of a shape are no choice of the player.
    if (!place || !place.options.includes(part.id) || (place.part?.id !== part.id && usual?.find(p => p.name === name)?.part?.id === part.id)) continue;
    next = withPart(catalog, next, place, part.id, part.material);
  }
  // The same goes for a handle.
  if (shape?.path.length && shape.weapon.part.id !== old.id && basesFor(catalog, next).includes(old.id)) next = withBase(catalog, next, old.id);
  return shapeOf(catalog, next)?.weapon === weapon ? next : fresh;
}
/** The weapon in every shape, by the id of the shape. Without a weapon they are all new. */
export const shapesOf = (catalog: Catalog, old: Part | null, material: string): Record<string, Part> =>
  Object.fromEntries(catalog.weapons.map(w => [w.id, old ? reshape(catalog, w, old) : freshWeapon(catalog, w, material)]));

/** Whether two weapons have the same parts of the same materials. */
export const samePart = (a: Part | null | undefined, b: Part | null | undefined): boolean => a === b || (!!a && !!b && a.id === b.id && a.material === b.material
  && Object.keys({...a.slots, ...b.slots}).every(key => samePart(a.slots[key], b.slots[key])));

// Materials

/** The materials that some part of the weapon can be made of. */
export function materialsOf(catalog: Catalog, whole: Part): Material[] {
  const parts = rowsOf(catalog, whole).flatMap(({part}) => part ? [part.id] : []), some = new Set(parts.flatMap((id): Material[] => materialsFor(catalog, id)));
  // One without a list takes anything, but what only a leather grip takes says nothing about a weapon.
  const strict = new Set(parts.filter(id => catalog.parts[id]?.materials.length).flatMap((id): Material[] => materialsFor(catalog, id)));
  return catalog.materials.filter(m => (strict.size ? strict : some).has(m));
}
export const materialText = ({name, hardness, density, flexibility}: Material) => `${name.trim()}: hardness ${hardness}, density ${density}, flexibility ${flexibility}.`;

const COLORS = ['black', 'blue', 'brown', 'cyan', 'gray', 'green', 'light_blue', 'light_gray', 'lime', 'magenta', 'orange', 'pink', 'purple', 'red', 'white', 'yellow'];
/** The materials of the game itself. Those of mods have the name of the mod in front. */
export const BASIC = new Set([
  ...'netherite diamond iron gold copper emerald amethyst lapis redstone nether_quartz flint obsidian minecraft_crying_obsidian'.split(' '),
  ...'stone andesite diorite granite calcite dripstone deepslate blackstone netherrack nether_brick end_stone prismarine purpur_block sandstone red_sandstone sculk magma'.split(' '),
  ...'wood oak spruce birch jungle acacia dark_oak mangrove cherry bamboo crimson warped'.split(' '),
  ...'bone leather rabbit_hide phantom_membrane feather string kelp vine twisting_vine weeping_vine pufferfish blaze_rod end_rod flint_and_steel glass tinted_glass'.split(' '),
  // The pack calls light blue glass only "light_blue".
  ...COLORS.map(c => c === 'light_blue' ? c : `${c}_glass`), ...COLORS.map(c => `${c}_wool`),
]);

// What a part does

/** Works out arithmetic such as `[material.hardness]*0.6 + 2`, as the engine does. NaN if it cannot be read. */
function work(text: string, valueOf: (name: string) => number): number {
  const tokens = text.match(/\[[^\]]*]|[a-z]+|[\d.]+|\S/gi) ?? [];
  let at = 0;
  const take = (token: string) => tokens[at] === token && ++at > 0;
  function sum(): number {
    let value = product();
    for (;;) if (take('+')) value += product(); else if (take('-')) value -= product(); else return value;
  }
  function product(): number {
    let value = signed();
    for (;;) if (take('*')) value *= signed(); else if (take('/')) value /= signed(); else return value;
  }
  function signed(): number {
    if (take('-')) return -signed();
    take('+');
    const value = atom();
    // Below zero these formulas have no real result, and the bonus does not apply.
    return take('^') ? Math.max(value, 0) ** signed() : value;
  }
  function atom(): number {
    const token = tokens[at++] ?? '';
    if (token.startsWith('[')) return valueOf(token.slice(1, -1));
    if (/^[\d.]/.test(token)) return Number(token);
    if (token !== '(' && !take('(')) return NaN;
    const values = [sum()];
    while (take(',')) values.push(sum());
    if (!take(')')) return NaN;
    return token === '(' ? values[0]! : token === 'min' ? Math.min(...values) : token === 'max' ? Math.max(...values) : token === 'floor' ? Math.floor(values[0]!) : token === 'ceil' ? Math.ceil(values[0]!) : NaN;
  }
  const value = sum();
  return at === tokens.length ? value : NaN;
}

const decimals = (value: number, most = 2) => value.toLocaleString('en-US', {maximumFractionDigits: most});
/** Stats whose plain numbers are shares: 0.25 means 25%. Of those that parts have. */
const SHARES = ['Draw speed', 'Critical chance', 'Critical damage', 'Overheal', 'Mana cost reduction'];
const SHOWN = 3;
/** What a part of this weapon does, such as "+0.2 attack speed, +0.2 armor". Never with a formula. */
export function doesOf(catalog: Catalog, whole: Part, id: string, most = SHOWN): string {
  const kind = catalog.parts[id], parts = rowsOf(catalog, whole).flatMap(({part}) => part ? [part] : []), part = parts.find(p => p.id === id);
  if (!kind?.attrs.length) return 'No stats listed';
  const material = part && materialOf(catalog, part.material), size = Math.max(1, parts.reduce((all, p) => all + (catalog.parts[p.id]?.size ?? 0), 0));
  // The pack lists no mining speed for each material. The engine counts with these too.
  const values: Record<string, number> = {'material.hardness': material?.hardness ?? 0, 'material.density': material?.density ?? 0, 'material.flexibility': material?.flexibility ?? 0, 'collect.add.module.blade_size': size, 'material.mining_level': 3, 'material.mining_speed': 8};
  const sums = new Map<string, {attr: string; op: string; value: number}>();
  for (const [attr, op, text] of kind.attrs) {
    const value = work(text, name => values[name] ?? 0), key = `${attr} ${op}`, there = sums.get(key);
    if (!Number.isFinite(value)) continue;
    if (!there) sums.set(key, {attr, op, value});
    else if (op === 'x') there.value = (1 + there.value) * (1 + value) - 1;
    else there.value += value;
  }
  const all = [...sums.values()].flatMap(({attr, op, value}) => {
    const size = op === '%' || SHARES.includes(attr) ? `${decimals(Math.abs(value) * 100, 1)}%` : decimals(Math.abs(value)), what = attr.toLowerCase();
    if (op === 'x') return decimals(1 + value) === '1' ? [] : [`×${decimals(1 + value)} ${what}`];
    return /^0%?$/.test(size) ? [] : [`${value < 0 ? '-' : '+'}${size} ${what}`];
  });
  if (!all.length) return `Nothing in ${material?.name.trim().toLowerCase() ?? 'this material'}`;
  return all.length > most ? `${all.slice(0, most).join(', ')} and ${all.length - most} more` : all.join(', ');
}

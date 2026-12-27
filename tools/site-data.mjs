// Works out the lists that pages show without the engine, into web/public/data: npm run data, in web/.
// Run it after every change to the engine, to content/ or to HIDDEN_CLASSES. Their types are in web/src/data/load.ts.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {isHidden} from '../web/src/data/hidden.ts';
import {call} from '../web/src/engine/engine.js';
import {isMainPart, partRows} from '../web/src/engine/logic.js';
import {classNumbers} from './class-numbers.mjs';

const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'web/public/data');
const {instance} = await WebAssembly.instantiate(await readFile(path.join(root, 'web/public/engine.wasm')), {});
function request(method, url, body) {
  const {status, text} = call(instance.exports, method, url, body && JSON.stringify(body)), answer = JSON.parse(text);
  if (status !== 200) throw Error(`${url}: ${answer.error}`);
  return answer;
}
const ask = (method, url, body) => request(method, `/api/builder/${url}`, body);

const catalog = ask('GET', 'catalog'), combos = ask('GET', 'combos');
const classes = catalog.classes.filter(c => !isHidden(c.id));
const by = (list, key = 'id') => new Map(list.map(x => [x[key], x]));
const classOf = by(classes), itemOf = by(catalog.items), spellOf = by(catalog.spells), passiveOf = by(catalog.passives, 'code'), gemOf = by(catalog.gems);
const affixOf = by(catalog.affixes), enchantOf = by(catalog.enchants), materialOf = by(catalog.materials);

const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f'\u2019]/g, '').toLowerCase();
const slug = text => fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const title = text => text.replaceAll('_', ' ').replace(/\b[a-z]/g, c => c.toUpperCase());
const half = score => Math.round(score * 2) / 2;

// Ready builds

const KINDS = {'Class build': 'class', 'Class pair': 'pair', Mechanic: 'mechanic', 'Guide build': 'guide'};
const ARMOR = ['Helmet', 'Chestplate', 'Leggings', 'Boots'];

/** What the engine calls a weapon made of parts. It names only the one in the main hand. */
const madeName = (build, gear) => ask('POST', 'evaluate', {...build, weapon: gear, offhand: ask('GET', 'new').offhand}).report.weapon.name;

function gearLine(build, slot, gear) {
  if (!gear.item && !gear.parts) return [];
  const item = itemOf.get(gear.item), main = gear.parts && (partRows(catalog, gear.parts).map(r => r.part).find(p => p && isMainPart(p.id)) ?? gear.parts);
  return [{
    slot,
    name: item ? item.name : madeName(build, gear),
    id: item?.id ?? null,
    icon: (item ? item.icon : materialOf.get(main.material)?.icon) ?? null,
    gems: gear.gems.map(g => ({name: gemOf.get(g.id).name, id: g.id, rarity: g.rarity})),
    more: [...gear.affixes.map(a => affixOf.get(a.id).name), ...gear.enchants.map(e => `${enchantOf.get(e.id).name} ${e.level}`)],
  }];
}

const usage = {items: {}, spells: {}, passives: {}, skills: {}, gems: {}, affixes: {}, enchantments: {}, materials: {}};
function use(type, id, build) {
  const list = usage[type][id] ??= [];
  if (!list.includes(build)) list.push(build);
}
function noteUsage(build, name) {
  const materials = part => { use('materials', part.material, name); Object.values(part.slots).forEach(materials); };
  for (const g of [build.weapon, build.offhand, ...build.armor, ...build.curios.map(c => c.gear)]) {
    if (g.item) use('items', g.item, name);
    if (g.parts) materials(g.parts);
    g.gems.forEach(x => use('gems', x.id, name));
    g.affixes.forEach(x => use('affixes', x.id, name));
    g.enchants.forEach(x => use('enchantments', x.id, name));
  }
  build.spells.forEach(s => use('spells', s.id, name));
  build.passives.forEach(p => use('passives', p.code, name));
  for (const c of build.classes) for (const [skill, rank] of Object.entries(c.skills)) if (rank) use('skills', `${c.id}|${skill}`, name);
}

function readyBuild(combo, n) {
  const build = ask('GET', `combos/${n}`);
  if ([...combo.classes, ...build.classes.map(c => c.id)].some(isHidden)) return [];
  const {report, analysis, cost} = ask('POST', 'evaluate', build), kind = KINDS[combo.kind];
  // "Venom crit duelist (Kensei)": the class stands next to the name everywhere.
  const name = kind === 'class' ? combo.name.replace(/ \([^)]*\)$/, '') : combo.name;
  noteUsage(build, slug(name));
  return [{
    n, slug: slug(name), name, kind, ...(combo.guide && {guide: combo.guide}),
    classes: combo.classes,
    dps: Math.round(report.dps),
    cost: {points: cost.total, passives: cost.passives, power: cost.power},
    why: combo.why.filter(Boolean), strengths: combo.strengths.filter(Boolean), weaknesses: combo.weaknesses.filter(Boolean),
    ratings: analysis.ratings.map(r => ({...r, score: half(r.score)})),
    parts: report.parts.toSorted((a, b) => b.dps - a.dps).slice(0, 4).map(p => ({name: p.name, share: Math.round(p.share * 1000) / 1000})),
    gear: [
      ...gearLine(build, 'Weapon', build.weapon), ...gearLine(build, 'Offhand', build.offhand),
      ...build.armor.flatMap((g, i) => gearLine(build, ARMOR[i], g)),
      ...build.curios.flatMap(c => gearLine(build, title(c.slot), c.gear)),
    ],
    skills: build.classes.map(c => ({
      class: c.id,
      list: classOf.get(c.id).skills.filter(s => c.skills[s.name]).map(s => ({name: s.name, rank: c.skills[s.name], icon: s.icon})),
    })),
    spells: build.spells.map(s => ({name: spellOf.get(s.id).name, id: s.id, level: s.level, icon: spellOf.get(s.id).icon})),
    passives: build.passives.map(p => passiveOf.get(p.code)).map(p => ({name: p.name, id: p.code, tree: p.tree, keystone: p.keystone, points: p.points, icon: p.icon})),
  }];
}
const builds = combos.flatMap(readyBuild);

// Classes

const colors = new Map(request('GET', '/api/classes').map(c => [c.id, c.color]));
const cards = classes.map(c => {
  const build = builds.find(b => b.kind === 'class' && b.classes[0] === c.id);
  return {
    id: c.id, name: c.name, color: colors.get(c.id), role: c.role, weapon: c.weapon, lock: c.lock, pitch: c.pitch, tags: c.tags.split(/, */),
    icons: c.skills.map(s => s.icon).filter(icon => icon !== null).slice(0, 3),
    strengths: c.strengths, watchOut: c.watch_out, weaponKind: catalog.weapons.find(w => w.classes.includes(c.name) && c.weapon.includes(w.name)).group,
    build: build.slug, starter: {name: build.name, why: build.why[0]},
  };
});

// Commands, from the page that has always been their source

const CODES = {lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&'};
const decode = text => text.replace(/&(lt|gt|quot|#39|amp);/g, (_, name) => CODES[name]);
/** Plain text, with code between backticks. */
const plain = html => decode(html.replace(/<\/?code>/g, '`').replace(/<[^>]+>/g, '')).trim();
const all = (html, pattern) => [...html.matchAll(pattern)].map(m => m.slice(1));

function commandGroup(html) {
  const [, name, text] = html.match(/<h2>(.*?)<\/h2><p>(.*?)<\/p>/s);
  const commands = all(html, /<div class="c( w)?"><button data-c="([^"]*)">.*?<\/code><p>(.*?)<\/p><\/div><\/div>/gs)
    .map(([careful, command, text]) => ({command: decode(command), text: plain(text), ...(careful && {careful: true})}));
  const steps = html.match(/<ol>(.*?)<\/ol><p>(.*?)<\/p>/s), more = html.match(/<details><summary>(.*?)<\/summary><div><p>(.*?)<\/p>(.*?)<\/details>/s);
  return {
    title: plain(name), text: plain(text), commands,
    ...(steps && {steps: all(steps[1], /<li>(.*?)<\/li>/gs).map(([x]) => plain(x)), note: plain(steps[2])}),
    ...(more && {table: {
      title: plain(more[1]), text: plain(more[2]), head: all(more[3], /<th>(.*?)<\/th>/gs).map(([x]) => plain(x)),
      rows: all(more[3], /<tr>(<td>.*?)<\/tr>/gs).map(([row]) => all(row, /<td>(.*?)<\/td>/gs).map(([x]) => plain(x))),
    }}),
  };
}
function readCommands(page) {
  const sections = all(page, /<section id="(\w+)">(.*?)<\/section>/gs);
  const groups = sections.filter(([id]) => id !== 'avoid').map(([, html]) => commandGroup(html));
  const avoid = sections.find(([id]) => id === 'avoid')[1], {title, text} = commandGroup(avoid);
  // The page lists the ids in tree order. Most follow from the name; the rest are matched by their place.
  const ids = groups.flatMap(g => g.table?.head[0] === 'Class' ? g.table.rows : []).filter(([id]) => classOf.has(id));
  const skills = Object.fromEntries(ids.map(([id, , list]) => {
    const known = list.replaceAll('`', '').split(', ');
    return [id, Object.fromEntries(classOf.get(id).skills.map((s, i) => {
      const guess = slug(s.name).replaceAll('-', '_');
      return [s.name, known.includes(guess) ? guess : known[i]];
    }))];
  }));
  return {
    intro: all(page.match(/<\/h1>(.*?)<input/s)[1], /<p>(.*?)<\/p>/gs).map(([x]) => plain(x)),
    groups,
    avoid: {title, text, items: all(avoid, /<li>(.*?)<\/li>/gs).map(([x]) => plain(x))},
    skills,
  };
}
const commands = readCommands(await readFile(path.join(root, 'content/pages/commands.html'), 'utf8'));
const terms = JSON.parse(await readFile(path.join(root, 'content/data/glossary.json'), 'utf8'));

// Search

const classNames = ids => {
  const [first, ...rest] = ids.map(id => classOf.get(id).name);
  return !first ? 'Any class' : rest.length > 1 ? `${first} and ${rest.length} more` : [first, ...rest].join(' and ');
};
const search = {
  items: catalog.items.map(i => [i.name, `${i.kind === 'Other' ? i.category : i.kind}, ${i.mod}`, i.icon, i.id]),
  spells: catalog.spells.map(s => [s.name, s.school ? `${title(s.school)} spell` : 'Spell', s.icon, s.id]),
  skills: classes.flatMap(c => c.skills.map(s => [s.name, `${c.name} skill`, s.icon, `${c.id}|${s.name}`])),
  passives: catalog.passives.map(p => [p.name, `${title(p.tree)} ${p.keystone ? 'keystone' : 'passive'}`, p.icon, p.code]),
  classes: cards.map(c => [c.name, `${c.role} class`, c.icons[0], c.id]),
  builds: builds.map(b => [b.name, `${classNames(b.classes)}, ${b.dps.toLocaleString('en-US')} DPS`, classOf.get(b.classes[0])?.skills[1].icon ?? null, b.slug, ...(b.guide ? [b.guide] : [])]),
  gems: catalog.gems.map(g => [g.name, g.unique ? 'Unique gem' : 'Gem', null, g.id]),
  affixes: catalog.affixes.map(a => [a.name, `Affix, ${a.attr}`, null, a.id]),
  enchantments: catalog.enchants.map(e => [e.name, e.max > 1 ? `Enchantment, up to level ${e.max}` : 'Enchantment', null, e.id]),
  materials: catalog.materials.map(m => [m.name, 'Weapon material', m.icon, m.id]),
  commands: commands.groups.flatMap(g => g.commands.map(c => [c.command, c.text.replaceAll('`', ''), null, c.command])),
  terms: terms.map(t => [t.name, `${t.type} in the glossary`, null, t.name]),
};

// The home page and the first page of the Builder

// The pictures on the "Weapon" card, with the colour behind each.
const WEAPONS = {
  Enigma: '#2FBF71', Masamune: '#4FC3E8', Mjolnir: '#6E8FE0', 'Runic Greataxe': '#35C9C3', 'Tri-Bow': '#C0588A', Magiscythe: '#7A6BE0', Hearthflame: '#E08A3C', Soulkeeper: '#7FA6B8',
};
const start = {
  weapons: Object.entries(WEAPONS).map(([name, color]) => ({name, color, icon: catalog.items.find(i => i.name === name).icon})),
  counts: Object.fromEntries(['items', 'spells', 'passives', 'skills'].map(type => [type, search[type].length])),
};

const lists = {start, classes: cards, builds, 'class-numbers': classNumbers(ask, classes, combos), usage, commands, terms, search};
await mkdir(out, {recursive: true});
for (const [name, list] of Object.entries(lists)) {
  const text = JSON.stringify(list);
  await writeFile(path.join(out, `${name}.json`), text);
  console.log(`${name}.json  ${Math.round(text.length / 1024)} kB`);
}

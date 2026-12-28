// Works out the lists that pages show without the engine, into web/public/data: npm run data, in web/.
// Run it after every change to the engine, to content/ or to HIDDEN_CLASSES. Their types are in web/src/data/load.ts.
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {registerHooks} from 'node:module';
import path from 'node:path';
import {isHidden} from '../web/src/data/hidden.ts';
import {call} from '../web/src/engine/engine.js';
import {classNumbers} from './class-numbers.mjs';
import {guideLists} from './guides.mjs';

// The sources of the site import each other without the ending of the file.
registerHooks({resolve: (name, from, next) => next(/^\.{1,2}\/(.*\/)?[^./]+$/.test(name) ? `${name}.ts` : name, from)});
const {reason, sheetOf} = await import('../web/src/data/sheet.ts');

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
const classOf = by(classes);

const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f'\u2019]/g, '').toLowerCase();
const slug = text => fold(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const title = text => text.replaceAll('_', ' ').replace(/\b[a-z]/g, c => c.toUpperCase());

// Ready builds

const KINDS = {'Class build': 'class', 'Class pair': 'pair', Mechanic: 'mechanic', 'Guide build': 'guide'};

const usage = {items: {}, spells: {}, passives: {}, skills: {}, gems: {}, affixes: {}, enchantments: {}, materials: {}};
function use(type, id, build) {
  const list = usage[type][id] ??= [];
  if (!list.includes(build)) list.push(build);
}
function noteUsage(build, name) {
  const materials = part => { if (part.material) use('materials', part.material, name); Object.values(part.slots).forEach(materials); };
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
  const kind = KINDS[combo.kind];
  // "Venom crit duelist (Kensei)": the class stands next to the name everywhere.
  const name = kind === 'class' ? combo.name.replace(/ \([^)]*\)$/, '') : combo.name;
  noteUsage(build, slug(name));
  return [{
    n, slug: slug(name), name, kind, ...(combo.guide && {guide: combo.guide, notes: build.notes.trim()}),
    why: combo.why.filter(Boolean),
    ...sheetOf(catalog, build, ask('POST', 'evaluate', build)),
    strengths: combo.strengths.filter(Boolean), weaknesses: combo.weaknesses.filter(Boolean),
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

/** The numbers of the class pages, with what they need from the catalog. */
function allNumbers() {
  const numbers = classNumbers(ask, classes, combos);
  for (const {id, skills, mastery, pairs} of classes) {
    const own = numbers.classes[id], build = builds.find(b => b.slug === cards.find(c => c.id === id).build);
    for (const s of skills) Object.assign(own.skills[s.name], {kind: s.kind, icon: s.icon, requires: s.requires});
    for (const r of own.ratings) r.why = reason(r.why);
    own.mastery = mastery.map(pair => pair.map(({name, text}) => ({name, text})));
    own.pairs = pairs.filter(([other]) => !isHidden(other));
    own.ready = {name: build.name, dps: build.dps, points: build.cost.points, classes: build.classes};
  }
  return numbers;
}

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
// Names of something else that hold a term, such as the skill "Marked For Death". The site does not mark the term in them.
const names = new Set([...classes.flatMap(c => [...c.skills.flatMap(s => [s.name, ...s.perks.map(p => p.name)]), ...c.mastery.flat().map(m => m.name)]), ...catalog.passives.map(p => p.name), ...catalog.spells.map(s => s.name)]);
for (const term of terms) {
  const longer = [...names].filter(name => name !== term.name && ` ${name} `.includes(` ${term.name} `) && !terms.some(t => t.name === name));
  if (longer.length) term.not = longer.sort();
}

// Two lists that the engine does not need

const GROUPS = {passive_effects: 'Passive tree', abilities: 'Class skill', mastery_effects: 'Weapon mastery'};
/** Lines such as "source | more_damage | rule", below a line for each group. */
function readMultipliers(text) {
  let group = '';
  return text.split(/\r?\n/).flatMap(line => {
    if (line.startsWith('===== ')) group = GROUPS[line.slice(6).trim()];
    const [, source, kind, rule] = line.match(/^(.*?) \| (.*?) \| (.*)$/) ?? [];
    return rule ? [{name: title(source.replace(/^mandala_/, '')), group, kind: kind.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase()), rule}] : [];
  });
}
const tables = {
  multipliers: readMultipliers(await readFile(path.join(root, 'content/data/multipliers.txt'), 'utf8')),
  beams: all(await readFile(path.join(root, 'content/pages/max-damage.html'), 'utf8'), /<tr><td>[^<]*<\/td><td>(?:<code>)?(superior_lib:greater_\w+_beam)(?:<\/code>)?<\/td><td>(.*?)<\/td>/g).map(([id, effect]) => ({id, effect: plain(effect)})),
};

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
const picture = (list, name) => list.find(x => x.name === name).icon;
const start = {
  weapons: Object.entries(WEAPONS).map(([name, color]) => ({name, color, icon: catalog.items.find(i => i.name === name).icon})),
  counts: {...Object.fromEntries(Object.keys(usage).map(type => [type, search[type].length])), ...Object.fromEntries(Object.entries(tables).map(([type, list]) => [type, list.length]))},
  pictures: {
    items: picture(catalog.items, 'Masamune'), spells: picture(catalog.spells, 'Blood Slash'), passives: picture(catalog.passives, 'Crimson Covenant'), skills: picture(classOf.get('bloodripper').skills, 'Reap'),
    materials: picture(catalog.materials, 'Amethyst'), multipliers: picture(catalog.passives, 'Vampiric Oath'), beams: picture(catalog.spells, 'Greater Lightning Beam'),
  },
};

const lists = {start, classes: cards, builds, 'class-numbers': allNumbers(), ...await guideLists({root, catalog, classes, builds, isHidden}), usage, commands, terms, tables, search};
await mkdir(out, {recursive: true});
for (const [name, list] of Object.entries(lists)) {
  const text = JSON.stringify(list);
  await writeFile(path.join(out, `${name}.json`), text);
  console.log(`${name}.json  ${Math.round(text.length / 1024)} kB`);
}

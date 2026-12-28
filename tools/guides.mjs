// The texts of the old build guide and of the class codex, as lists for the pages of today. site-data.mjs writes them.
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';

const MATERIALS = ['Iron', 'Diamond', 'Netherite', 'Pyrium Ingot', 'Mithril Ingot', 'Auric Ingot', 'Enderitium Ingot', 'Charged Auric Ingot'];
/** What each further class needs and costs. */
const FURTHER = [{power: 1, points: 5}, {power: 3, points: 10}, {power: 5, points: 10}];
const round = value => Number(value.toFixed(1));

export async function guideLists({root, catalog, classes, builds, isHidden}) {
  const read = name => readFile(path.join(root, name), 'utf8');
  const [, json] = (await read('content/pages/all-builds.html')).match(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/), old = JSON.parse(json);
  const codex = JSON.parse(await read('content/codex/classes.json'));
  const idOf = name => codex.find(c => c.n === name).id, item = id => catalog.items.find(i => i.id === id);

  const materials = MATERIALS.map(name => old.mt.find(m => m[0].toLowerCase() === name.toLowerCase() || m[7] === name.toLowerCase())).filter(Boolean);
  /** What the main part of a class weapon gives in each material. The guide has the rule for it as code: `h` is hardness, `d` density, `f` flexibility. */
  function materialOf([rule, what]) {
    const value = new Function('h', 'd', 'f', `return ${rule}`);
    return {what, rows: materials.map(([name, h, d, f]) => [name.replace(' Ingot', '').trim(), round(value(h, d, f))])};
  }
  function textsOf({id}) {
    const c = codex.find(x => x.id === id), b = old.bd.find(x => x.c === id), {f: rule} = old.cl.find(x => x.id === id), [atFirst, atFifth, between] = b.pt;
    const shown = list => list.filter(([other]) => !isHidden(other)), armor = name => ({items: old.as[name].ids, why: old.as[name].why});
    return {
      steps: c.loop, first: c.first, pick: c.pick, about: c.b, technique: c.tech,
      named: c.ab.filter(a => a.w).map(a => a.n),
      creates: Object.entries(c.mk), uses: Object.entries(c.us), pairs: shown(c.pairs.map(([name, why]) => [idOf(name), why])),
      build: {steps: b.rot, weak: b.weak, order: b.ord, points: [atFirst, atFifth], between},
      more: b.combo.map(([other, why], n) => ({id: other, ...FURTHER[n], why})).filter(m => !isHidden(m.id)), swap: shown(b.sup ?? []).map(([other, why]) => ({id: other, why})),
      material: rule ? materialOf(rule) : null,
      armor: armor(b.arm), otherArmor: armor(b.alt), otherWeapons: b.alts,
    };
  }
  const texts = Object.fromEntries(classes.map(c => [c.id, textsOf(c)]));
  const pairs = old.pb.map(p => ({
    slug: builds.find(b => b.name === p.n).slug, name: p.n, classes: p.c, tag: p.tag, why: p.w, bosses: p.B, weak: p.W, weapon: p.We, choices: p.C,
    stages: p.p.map(([name, points, lines]) => ({name, points, lines})),
  }));
  const named = new Set(Object.values(texts).flatMap(t => [...t.armor.items, ...t.otherArmor.items, ...t.otherWeapons]));

  // What the guides show from the data
  const folder = 'web/src/pages/Guide/texts', guides = await Promise.all((await readdir(path.join(root, folder))).map(name => read(`${folder}/${name}`)));
  const shown = guides.flatMap(text => [...text.matchAll(/^::items (.+)$/gm)].flatMap(m => m[1].trim().split(' ')));
  const nodes = new Map(catalog.passives.map(p => [p.code, p]));
  return {
    'class-texts': {classes: texts, pairs, items: Object.fromEntries([...named].map(id => { const {name, icon, kind} = item(id); return [id, {name, icon, kind}]; }))},
    guides: {
      items: Object.fromEntries(shown.map(id => { const {name, icon, kind, category, text, sources, damage, speed, armor} = item(id); return [id, {name, icon, kind: kind === 'Other' ? category : kind, text, sources, damage, speed, armor}]; })),
      tree: old.ks.map(([code]) => nodes.get(code)).map(({code, name, tree, keystone, points, text, conflicts, icon}) => ({code, name, tree, keystone, points, text, icon, conflicts: conflicts.map(other => nodes.get(other)?.name ?? other)})),
    },
  };
}

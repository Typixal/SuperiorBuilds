// What a build page shows of a build. tools/site-data.mjs uses it for the ready builds, and the page itself for a build from a link.
import type {Build, Catalog, Evaluation, Gear} from '../engine/types';
import {petsOf, writeBonus} from './extras';
import {wornIn} from './gear';
import type {BuildSheet} from './load';
import {partsName, specialsOf} from './parts';
import {named, passiveOf, passiveText, spellOf} from './picks';

const ARMOR = ['Helmet', 'Chestplate', 'Leggings', 'Boots'];
/** The engine writes "1330 per second against Training dummy". */
export const reason = (why: string) => why.replace(' per second against Training dummy', ' DPS on a training dummy').replace(' per second against ', ' DPS against ')
  .replace(/^\d{4,}(?= DPS)/, n => Number(n).toLocaleString('en-US'));

export function sheetOf(catalog: Catalog, build: Build, {report, analysis, cost}: Evaluation): BuildSheet {
  const name = <T extends {id: string; name: string}>(list: T[], id: string) => list.find(one => one.id === id)?.name ?? id;
  function line(slot: string, gear: Gear): BuildSheet['gear'] {
    const worn = wornIn(catalog, gear);
    return worn ? [{
      slot, name: worn.name, id: worn.item?.id ?? null, icon: worn.icon,
      parts: gear.parts ? specialsOf(catalog, gear.parts) : [],
      gems: gear.gems.map(g => ({name: name(catalog.gems, g.id), id: g.id, rarity: g.rarity})),
      affixes: gear.affixes.map(a => ({name: name(catalog.affixes, a.id), rarity: a.rarity})),
      enchants: gear.enchants.map(e => `${name(catalog.enchants, e.id)} ${e.level}`),
    }] : [];
  }
  const pets = petsOf(build);
  // The engine names some weapons after another of their parts.
  const called = (part: string) => build.weapon.parts && part === report.weapon.name ? partsName(catalog, build.weapon.parts) : part;
  return {
    classes: build.classes.map(c => c.id),
    dps: Math.round(report.dps),
    target: build.target.name,
    ...(build.exploits && {exploits: true as const}),
    cost: {points: cost.total, passives: cost.passives, power: cost.power},
    strengths: analysis.strengths, weaknesses: analysis.weaknesses,
    ratings: analysis.ratings.map(r => ({name: r.name, score: r.score, why: reason(r.why)})),
    parts: report.parts.filter(p => p.dps >= 0.05).sort((a, b) => b.dps - a.dps).slice(0, 4).map(p => ({name: called(p.name), share: Math.round(p.share * 1e4) / 1e4})),
    gear: [
      ...line('Weapon', build.weapon), ...line('Offhand', build.offhand),
      ...build.armor.flatMap((gear, n) => line(ARMOR[n]!, gear)),
      ...build.curios.flatMap(({slot, gear}) => line(named(slot), gear)),
    ],
    skills: build.classes.map(pick => {
      const kind = catalog.classes.find(c => c.id === pick.id);
      return {
        class: pick.id,
        list: (kind?.skills ?? []).filter(s => pick.skills[s.name]).map(s => ({
          name: s.name, rank: pick.skills[s.name]!, icon: s.icon,
          picks: [...new Set(s.options.flatMap(([, names]) => names))].filter(choice => pick.picks.includes(`${s.name}|${choice}`)),
        })),
        mastery: (kind?.mastery ?? []).flatMap((tier, n) => tier[(pick.mastery[n] ?? 0) - 1]?.name ?? []),
      };
    }),
    spells: build.spells.map(s => ({name: spellOf(catalog, s.id)?.name ?? s.id, id: s.id, level: s.level, icon: spellOf(catalog, s.id)?.icon ?? null})),
    passives: build.passives.map(({code, choice}) => {
      const node = passiveOf(catalog, code), chosen = node && node.choices.length > 1 && node.choices[choice]?.name;
      return {
        name: node?.name ?? code, id: code, tree: node?.tree ?? '', keystone: node?.keystone ?? false, points: node?.points ?? 0, icon: node?.icon ?? null,
        text: node ? passiveText(node) : '', ...(chosen && {choice: chosen}),
      };
    }),
    small: Object.entries(build.small).filter(([, count]) => count).map(([id, count]) => `${count} × ${name(catalog.small, id)}`),
    elixirs: build.elixirs.map(id => ({name: name(catalog.elixirs, id), icon: catalog.elixirs.find(e => e.id === id)?.icon ?? null})),
    ...(pets.length && {pets}),
    ...(build.extra.length && {extra: build.extra.map(writeBonus)}),
  };
}

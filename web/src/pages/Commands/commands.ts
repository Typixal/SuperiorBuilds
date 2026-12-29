import type {BuildSheet, ClassCard, CommandGroup, Commands} from '../../data/load';
import {fold} from '../../engine/logic.js';

const LEARN = '/superior_skills pst learn @s superior_skills:';
const POINTS: CommandGroup = {
  title: 'Get the points', text: 'Sets you up to pay for everything below.', commands: [
    {command: '/superior_skills pst points add @s superior_skills:generic 500', text: 'Class points'},
    {command: '/superior_skills pst points add @s superior_skills:passive 1000', text: 'Passive points'},
    {command: '/superior_difficulty power set 10', text: 'Power Level, needed for extra classes'},
  ],
};
const listed = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** A section in the address. */
export const groupId = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-');

/** The commands that set up a build. `missing` names the classes whose skill IDs the pack does not list. */
export function fromBuild(sheet: Pick<BuildSheet, 'skills' | 'gear' | 'spells'>, classes: ClassCard[], ids: Commands['skills']): {groups: CommandGroup[]; missing: string[]} {
  const groups = [POINTS], missing: string[] = [];
  const add = (title: string, text: string, commands: CommandGroup['commands']) => { if (commands.length) groups.push({title, text, commands}); };
  for (const {class: id, list} of sheet.skills) {
    const name = classes.find(c => c.id === id)?.name ?? 'a class that this site leaves out', known = ids[id];
    if (!known) {
      if (!missing.includes(name)) missing.push(name);
      continue;
    }
    add(`${name} skills`, 'Learn ranks in this order.', [
      {command: `${LEARN}unlock_${id}1`, text: `Unlock ${name}`},
      ...list.filter(s => known[s.name]).flatMap(s => Array.from({length: s.rank}, (_, n) => ({command: `${LEARN}${known[s.name]}${n + 1}`, text: `${s.name}, rank ${n + 1}`}))),
    ]);
  }
  const made = sheet.gear.filter(g => !g.id).map(g => g.name);
  add('Gear', 'Hold or wear each piece before adding gems.', [
    ...sheet.gear.filter(g => g.id).map(g => ({command: `/give @s ${g.id}`, text: `${g.slot}: ${g.name}`})),
    ...(made.length ? [{command: '/give @s miapi:modular_work_bench', text: `Build ${listed(made)} on this`}] : []),
  ]);
  const gems = new Map<string, {name: string; times: number}>();
  for (const {id, name} of sheet.gear.flatMap(g => g.gems)) gems.set(id, {name, times: (gems.get(id)?.times ?? 0) + 1});
  add('Gems', 'Each command gives one gem. Repeat it for more.', [...gems].map(([id, {name, times}]) => ({command: `/apoth gem fromPreset ${id}`, text: times > 1 ? `${name}, needed ${times} times` : name})));
  add('Spells', 'Put the scrolls in your spell book.', sheet.spells.map(s => ({command: `/createScroll ${s.id} ${s.level}`, text: `${s.name}, level ${s.level}`})));
  return {groups, missing};
}

/** What fits a search: commands with every word, and rows of the tables. */
export function sift(groups: CommandGroup[], query: string): CommandGroup[] {
  const words = fold(query).split(/\s+/).filter(Boolean), fits = (...texts: string[]) => { const all = fold(texts.join(' ').replaceAll('`', '')); return words.every((word: string) => all.includes(word)); };
  if (!words.length) return groups;
  return groups.flatMap(group => {
    const {steps, note, table, ...rest} = group, commands = group.commands.filter(c => fits(group.title, c.command, c.text)), rows = table?.rows.filter(row => fits(...row)) ?? [];
    return commands.length + rows.length ? [{...rest, commands, ...(table && rows.length && {table: {...table, rows}})}] : [];
  });
}

import {expect, test} from 'vitest';
import {isPath, rankLines, skillText} from '../src/pages/Builder/skills';

test('rank texts become one line per rank', () => {
  expect(rankLines('r2: Uses 2; Cooldown 105s')).toEqual([{rank: 2, text: 'Uses 2; Cooldown 105s'}]);
  expect(rankLines('r2: Shockwave Spell level 1; Static Shock Duration 6s; r3: Shockwave Spell level 2')).toEqual([
    {rank: 2, text: 'Shockwave Spell level 1; Static Shock Duration 6s'}, {rank: 3, text: 'Shockwave Spell level 2'},
  ]);
  expect(rankLines('Frost: r2: Level 1; r3: Level 2')).toEqual([{rank: 2, text: 'Level 1'}, {rank: 3, text: 'Level 2'}]);
  expect(rankLines('Nothing about ranks')).toEqual([]);
});

test('the text of a skill is split into lines and points', () => {
  expect(skillText('Hits consume a use.\n▸ Bosses: Deal 1%.\n▸ Others: Execute.\nStore up to 1 use.')).toEqual([
    'Hits consume a use.', ['Bosses: Deal 1%.', 'Others: Execute.'], 'Store up to 1 use.',
  ]);
});

test('skills that do not simply follow each other are no path', () => {
  const skill = (name: string, requires: string) => ({name, requires});
  expect(isPath([skill('A', ''), skill('B', 'A')])).toBe(true);
  expect(isPath([skill('A', ''), skill('B', 'A'), skill('C', 'A')])).toBe(false);
});

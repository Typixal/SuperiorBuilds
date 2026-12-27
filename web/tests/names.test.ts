import {expect, test} from 'vitest';
import type {ClassCard} from '../src/data/load';
import {classLine, firstSentence, partsLine} from '../src/data/names';

const classes = [['bloodripper', 'Bloodripper'], ['berserker', 'Berserker'], ['vampire', 'Vampire']].map(([id, name]) => ({id, name})) as ClassCard[];

test('one class, two classes, and more', () => {
  expect(classLine(['bloodripper'], classes)).toBe('Bloodripper');
  expect(classLine(['bloodripper', 'berserker'], classes)).toBe('Bloodripper and Berserker');
  expect(classLine(['bloodripper', 'berserker', 'vampire'], classes)).toBe('Bloodripper and 2 more');
  expect(classLine([], classes)).toBe('No class');
});
test('a class that the site does not show is not named', () => {
  expect(classLine(['paladin', 'vampire'], classes)).toBe('Vampire');
});
test('a card shows the first sentence only', () => {
  expect(firstSentence('It multiplies Elbow Drop by 3.5 and more. The rest is long.')).toBe('It multiplies Elbow Drop by 3.5 and more.');
  expect(firstSentence('No end')).toBe('No end');
  expect(firstSentence(undefined)).toBe('');
});
test('what an imported build holds', () => {
  const gear = (item = '', parts: object | null = null) => ({item, parts});
  const build = {classes: [{skills: {A: 1, B: 5}}, {skills: {C: 2}}], weapon: gear('', {}), offhand: gear(), armor: [gear('x'), gear(), gear(), gear()], curios: [{gear: gear('y')}, {gear: gear()}], spells: [{}], passives: []};
  expect(partsLine(build as never)).toBe('3 skills, 3 pieces of gear, 1 spell and 0 passives.');
});

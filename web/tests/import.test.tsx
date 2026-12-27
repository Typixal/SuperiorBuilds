// @vitest-environment jsdom
import {render, screen} from '@testing-library/react';
import {fireEvent} from '@testing-library/dom';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';

const gear = {item: '', parts: null}, build = {name: 'Odd one', classes: [], weapon: gear, offhand: gear, armor: [], curios: [], spells: [], passives: []};
vi.mock('../src/engine/client', () => ({
  importBuild: async () => ({build, skipped: ['Helmet: item this version does not know']}), evaluate: async () => { throw Error('no'); },
}));
vi.mock('../src/data/load', () => ({load: async () => [], loadSettings: async () => null}));
vi.stubGlobal('matchMedia', () => ({matches: false, addEventListener() {}}));

test('what the code holds but this version does not know is listed, and the build can still be opened', async () => {
  const {Import} = await import('../src/pages/Start/Import');
  render(<MemoryRouter><Import /></MemoryRouter>);
  fireEvent.change(screen.getByRole('textbox'), {target: {value: 'SB1-x'}});
  expect(await screen.findByText('Helmet: item this version does not know')).toBeTruthy();
  expect(screen.getByRole('heading', {name: 'Left out'})).toBeTruthy();
  expect(screen.getByText('?')).toBeTruthy();
  expect(screen.getByRole('button', {name: 'Open build'})).toHaveProperty('disabled', false);
});

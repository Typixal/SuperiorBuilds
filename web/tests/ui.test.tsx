// @vitest-environment jsdom
import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, expect, test, vi} from 'vitest';
import {Gain} from '../src/ui/Gain';
import {Meter} from '../src/ui/Meter';
import {SplitBar} from '../src/ui/SplitBar';
import {Sprite} from '../src/ui/Sprite';

vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} });
afterEach(cleanup);
const text = (node: React.ReactNode) => render(node).container.textContent;

test.each([[379, '+379'], [-12, '-12'], [0, '±0'], [0.4, '±0'], [-0.4, '±0'], [1643.6, '+1,644']])('a change of %s reads %s', (value, written) => {
  expect(text(<Gain value={value} />)).toBe(written);
});
test('a change can name its unit', () => {
  expect(text(<Gain value={379} unit />)).toBe('+379 DPS');
});
test('a change that could not be worked out is not a number', () => {
  expect(text(<Gain value={NaN} />)).toBe('?');
});

const filled = () => [...screen.getByRole('meter').querySelectorAll<HTMLElement>('[data-fill]')].map(bar => bar.style.width);
test('a score of 2.5 fills two segments and a half', () => {
  render(<Meter name="Toughness" score={2.5} why="32.5 health" />);
  expect(filled()).toEqual(['100%', '100%', '50%', '0%', '0%']);
  expect(screen.getByRole('meter', {name: 'Toughness'}).getAttribute('aria-valuetext')).toBe('2.5 of 5');
  expect(screen.getByText('2.5 of 5')).toBeTruthy();
  expect(screen.getByText('32.5 health')).toBeTruthy();
});
test('a word can stand in for the score, which is still read out', () => {
  render(<Meter name="Toughness" score={2.5} word="Fair" />);
  expect(screen.getByText('Fair')).toBeTruthy();
  expect(screen.queryByText('2.5 of 5')).toBeNull();
  expect(screen.getByRole('meter').getAttribute('aria-valuetext')).toBe('Fair, 2.5 of 5');
});

test('something without a picture shows its first letter', () => {
  const {container} = render(<Sprite icon={null} name="Celestial Jellyfish Mask" size={48} />);
  expect(container.textContent).toBe('C');
  expect(container.querySelector('img')).toBeNull();
});
test('a picture is hidden from screen readers unless it stands alone', () => {
  const {container, rerender} = render(<Sprite icon={3} name="Aethersent Cape" size={48} />);
  expect(container.querySelector('img')!.alt).toBe('');
  rerender(<Sprite icon={3} name="Aethersent Cape" size={48} alone />);
  expect(screen.getByRole('img', {name: 'Aethersent Cape'})).toBeTruthy();
  rerender(<Sprite icon={null} name="Aethersent Cape" size={48} alone />);
  expect(screen.getByRole('img', {name: 'Aethersent Cape'})).toBeTruthy();
});

test('the split bar names its parts and puts the small ones together', () => {
  render(<SplitBar parts={[{name: 'Sickle', share: 0.92}, {name: 'Harvest', share: 0.05}, {name: 'Needles', share: 0.02}, {name: 'Slash', share: 0.004}, {name: 'Devour', share: 0.002}]} />);
  const bar = screen.getByRole('img');
  expect(bar.getAttribute('aria-label')).toBe('Sickle 92%, Harvest 5%, Needles 2%, the rest 1%');
  expect(bar.children).toHaveLength(4);
});
test('the split bar of a build that does no damage is empty', () => {
  render(<SplitBar parts={[]} />);
  expect(screen.getByRole('img', {name: 'No damage'}).children).toHaveLength(0);
});

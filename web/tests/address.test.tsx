// @vitest-environment jsdom
import {act, render} from '@testing-library/react';
import {createBrowserRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {expect, test} from 'vitest';
import {useAddress} from '../src/ui/useAddress';

test('filters changed before the page is drawn again all stay in the address', async () => {
  let page!: ReturnType<typeof useAddress>;
  const Page = () => { page = useAddress(); return null; };
  await act(async () => { render(<RouterProvider router={createBrowserRouter([{path: '*', element: <Page />}])} />); });
  const drawn = page;
  await act(async () => drawn.set({class: 'bloodripper'}));
  await act(async () => drawn.set({cost: 'low'}));
  expect(Object.fromEntries(new URLSearchParams(location.search))).toEqual({class: 'bloodripper', cost: 'low'});
  await act(async () => drawn.clear(['cost']));
  expect(location.search).toBe('?cost=low');
});

test('what was typed last does not land in the address of the next page', async () => {
  let page!: ReturnType<typeof useAddress>;
  const Page = () => { page = useAddress(); return null; };
  history.replaceState(null, '', '/builds');
  await act(async () => { render(<RouterProvider router={createBrowserRouter([{path: '*', element: <Page />}])} />); });
  await act(async () => page.type('reap'));
  // The address is ahead of what is drawn, as while a link opens.
  history.pushState(null, '', '/classes/reaper');
  await act(async () => { await new Promise(done => setTimeout(done, 300)); });
  expect(location.pathname + location.search).toBe('/classes/reaper');
});

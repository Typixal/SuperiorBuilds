import type {ReactNode} from 'react';
import {Navigate, useLocation} from 'react-router';
import {lists, useList} from '../../data/useList';
import {newAddress} from '../../data/old';

/** Leads an address of the old site to its page of today. Any other address shows the page inside. */
export function Old({children}: {children: ReactNode}) {
  const {pathname, hash} = useLocation(), to = newAddress(pathname, hash);
  if (!to) return children;
  return to.startsWith('guide:') ? <GuideBuild name={to.slice(6)} /> : <Navigate to={to} replace />;
}

function GuideBuild({name}: {name: string}) {
  const {list: builds, error} = useList(lists.builds), build = builds?.find(b => b.guide === name);
  return (builds || error) && <Navigate to={build ? `/builds/${build.slug}` : '/builds'} replace />;
}

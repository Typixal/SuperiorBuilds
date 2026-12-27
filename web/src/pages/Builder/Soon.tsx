import {useLocation} from 'react-router';
import {Layout} from './Layout';
import {STEPS} from './Steps';

/** Stands in for a step that is not built yet. */
export function Soon() {
  const {pathname} = useLocation(), n = STEPS.findIndex(s => pathname.startsWith(`/build/${s.id}`)), next = STEPS[n + 1];
  return <Layout main={null} back={{to: `/build/${STEPS[n - 1]!.id}`, name: 'Back'}} next={next && {to: `/build/${next.id}`, name: next.name.toLowerCase()}} />;
}

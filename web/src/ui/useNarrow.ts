import {useSyncExternalStore} from 'react';

const narrow = matchMedia('(max-width: 999px)');
const subscribe = (tell: () => void) => {
  narrow.addEventListener('change', tell);
  return () => narrow.removeEventListener('change', tell);
};
/** Whether the page has its layout for phones. Only for what CSS cannot do, such as opening a sheet. */
export const useNarrow = () => useSyncExternalStore(subscribe, () => narrow.matches);

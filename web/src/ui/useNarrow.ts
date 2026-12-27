import {useSyncExternalStore} from 'react';

function watch(query: string) {
  const media = matchMedia(query), subscribe = (tell: () => void) => {
    media.addEventListener('change', tell);
    return () => media.removeEventListener('change', tell);
  };
  return () => useSyncExternalStore(subscribe, () => media.matches);
}
/** Whether the page has its layout for phones. Only for what CSS cannot do, such as opening a sheet. */
export const useNarrow = watch('(max-width: 999px)');
/** Whether the results fit beside a step. */
export const useWide = watch('(min-width: 1280px)');

import {useEffect} from 'react';

/** Names the browser tab after the page. */
export function useTitle(title: string | null) {
  useEffect(() => { document.title = title ? `${title} · Superior Builds` : 'Superior Builds'; }, [title]);
}

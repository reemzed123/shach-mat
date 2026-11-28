/** Minimal hash router – keeps the app a static, offline-friendly bundle. */
import { useSyncExternalStore } from 'react';

export type Route = { name: 'home' } | { name: 'board' } | { name: 'play' } | { name: 'settings' } | { name: 'about' };

function parse(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  switch (path) {
    case 'board': return { name: 'board' };
    case 'play': return { name: 'play' };
    case 'settings': return { name: 'settings' };
    case 'about': return { name: 'about' };
    default: return { name: 'home' };
  }
}

const subscribe = (cb: () => void) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parse(hash);
}

export const href = (r: Route['name']) => (r === 'home' ? '#/' : `#/${r}`);

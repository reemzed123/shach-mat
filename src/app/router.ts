/** Minimal hash router – keeps the app a static, offline-friendly bundle. */
import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' } | { name: 'board' } | { name: 'play' } | { name: 'review' } | { name: 'settings' } | { name: 'about' }
  | { name: 'progress' } | { name: 'daily' } | { name: 'placement' }
  | { name: 'course'; id: string }
  | { name: 'lesson'; id: string; step: number };

export function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'board': return { name: 'board' };
    case 'play': return { name: 'play' };
    case 'review': return { name: 'review' };
    case 'progress': return { name: 'progress' };
    case 'daily': return { name: 'daily' };
    case 'placement': return { name: 'placement' };
    case 'settings': return { name: 'settings' };
    case 'about': return { name: 'about' };
    case 'learn': if (parts[1]) return { name: 'course', id: parts[1] }; break;
    case 'lesson': if (parts[1]) return { name: 'lesson', id: parts[1], step: Math.max(0, Number(parts[2]) || 0) }; break;
  }
  return { name: 'home' };
}

const subscribe = (cb: () => void) => { window.addEventListener('hashchange', cb); return () => window.removeEventListener('hashchange', cb); };

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parse(hash);
}

export const href = (r: 'home' | 'board' | 'play' | 'review' | 'settings' | 'about' | 'progress' | 'daily' | 'placement') => (r === 'home' ? '#/' : `#/${r}`);

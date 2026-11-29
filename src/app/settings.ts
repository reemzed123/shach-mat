/** User preferences (per device). Progress data will live in IndexedDB (storage module). */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { PieceSetId } from '../ui/board/pieceSets';

export type BoardTheme = 'classic' | 'green' | 'blue' | 'contrast';
export type ColorScheme = 'system' | 'light' | 'dark';

export interface Settings {
  boardTheme: BoardTheme;
  pieceSet: PieceSetId;
  coordinates: boolean;
  colorScheme: ColorScheme;
  speech: boolean;
  sound: boolean;
  speechRate: number;
  set: (patch: Partial<Omit<Settings, 'set'>>) => void;
}

const safeStorage = createJSONStorage(() => {
  try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; }
  catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }; }
});

export const useSettings = create<Settings>()(persist(
  set => ({
    boardTheme: 'classic',
    pieceSet: 'celtic',
    coordinates: true,
    colorScheme: 'system',
    speech: true,
    sound: true,
    speechRate: 0.9,
    set: patch => set(patch),
  }),
  { name: 'chess-academy.settings', storage: safeStorage, version: 3, migrate: s => ({ pieceSet: 'celtic', sound: true, ...(s as object) }) as Settings },
));

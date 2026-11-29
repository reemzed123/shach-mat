/**
 * Learner progress, per profile (several learners can share one device).
 * Stored locally only – nothing leaves the device. Export/import gives a manual backup.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { LevelId } from '../engine/strength';
import type { Topic } from '../lessons/types';

export interface LessonRecord {
  completed: boolean;
  stars: 0 | 1 | 2 | 3;
  bestMistakes: number;
  attempts: number;
  lastStep: number;
  updatedAt: number;
}

export interface GameStats { played: number; won: number; drawn: number; lost: number; bestWinLevel: number }
export interface DailyState { lastDate: string; streak: number; best: number; total: number }

export interface Profile {
  id: string;
  name: string;
  level: LevelId;
  levelChosen: boolean;
  placementLevel?: LevelId;
  lessons: Record<string, LessonRecord>;
  /** Mistakes per topic – the basis for "topics you find hard". */
  topicMistakes: Partial<Record<Topic, number>>;
  points: number;
  achievements: Record<string, number>;
  games: GameStats;
  daily: DailyState;
  reviews: number;
  last?: { lessonId: string; step: number; at: number };
}

interface ProgressState {
  activeId: string;
  profiles: Record<string, Profile>;
  setLevel: (level: LevelId, fromPlacement?: boolean) => void;
  saveStep: (lessonId: string, step: number) => void;
  completeLesson: (lessonId: string, stars: 1 | 2 | 3, mistakes: number, topics: Topic[], points: number) => void;
  addTopicMistake: (topics: Topic[]) => void;
  recordGame: (result: 'won' | 'drawn' | 'lost', level: LevelId) => void;
  recordReview: () => void;
  unlock: (ids: string[]) => void;
  resetProgress: () => void;
  addProfile: (name: string) => string;
  switchProfile: (id: string) => void;
  renameProfile: (id: string, name: string) => void;
  deleteProfile: (id: string) => void;
  importProfiles: (data: unknown) => boolean;
}

export const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayBefore = (key: string) => { const [y, m, d] = key.split('-').map(Number); return todayKey(new Date(y, m - 1, d - 1)); };

export const newProfile = (id: string, name: string): Profile => ({
  id, name, level: 1, levelChosen: false, lessons: {}, topicMistakes: {}, points: 0, achievements: {},
  games: { played: 0, won: 0, drawn: 0, lost: 0, bestWinLevel: 0 },
  daily: { lastDate: '', streak: 0, best: 0, total: 0 },
  reviews: 0,
});

/** Fills fields added in later versions. */
const upgrade = (p: Partial<Profile> & { id: string; name: string }): Profile => ({ ...newProfile(p.id, p.name), ...p } as Profile);

const storage = createJSONStorage(() => {
  try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); return localStorage; }
  catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }; }
});

export const useProgress = create<ProgressState>()(persist(
  (set, get) => {
    const update = (fn: (p: Profile) => Profile) => set(s => ({ profiles: { ...s.profiles, [s.activeId]: fn(s.profiles[s.activeId]) } }));
    return {
      activeId: 'default',
      profiles: { default: newProfile('default', 'אני') },
      setLevel: (level, fromPlacement) => update(p => ({ ...p, level, levelChosen: true, placementLevel: fromPlacement ? level : p.placementLevel })),
      saveStep: (lessonId, step) => update(p => {
        if (lessonId.startsWith('daily.')) return p;
        const rec = p.lessons[lessonId] ?? { completed: false, stars: 0, bestMistakes: 999, attempts: 0, lastStep: 0, updatedAt: 0 };
        return { ...p, lessons: { ...p.lessons, [lessonId]: { ...rec, lastStep: step, updatedAt: Date.now() } }, last: { lessonId, step, at: Date.now() } };
      }),
      completeLesson: (lessonId, stars, mistakes, _topics, points) => update(p => {
        if (lessonId.startsWith('daily.')) {
          const today = todayKey();
          if (p.daily.lastDate === today) return p;
          const streak = p.daily.lastDate === dayBefore(today) ? p.daily.streak + 1 : 1;
          return { ...p, points: p.points + 15, daily: { lastDate: today, streak, best: Math.max(streak, p.daily.best), total: p.daily.total + 1 } };
        }
        const rec = p.lessons[lessonId];
        const firstTime = !rec?.completed;
        return {
          ...p,
          points: p.points + (firstTime ? points : Math.max(0, stars - (rec?.stars ?? 0)) * 5),
          lessons: { ...p.lessons, [lessonId]: {
            completed: true,
            stars: Math.max(stars, rec?.stars ?? 0) as 1 | 2 | 3,
            bestMistakes: Math.min(mistakes, rec?.bestMistakes ?? 999),
            attempts: (rec?.attempts ?? 0) + 1,
            lastStep: 0,
            updatedAt: Date.now(),
          } },
          last: p.last?.lessonId === lessonId ? undefined : p.last,
        };
      }),
      addTopicMistake: topics => update(p => {
        const tm = { ...p.topicMistakes };
        for (const t of topics) tm[t] = (tm[t] ?? 0) + 1;
        return { ...p, topicMistakes: tm };
      }),
      recordGame: (result, level) => update(p => ({
        ...p,
        points: p.points + (result === 'won' ? 10 + level * 5 : result === 'drawn' ? 5 : 2),
        games: {
          played: p.games.played + 1,
          won: p.games.won + (result === 'won' ? 1 : 0),
          drawn: p.games.drawn + (result === 'drawn' ? 1 : 0),
          lost: p.games.lost + (result === 'lost' ? 1 : 0),
          bestWinLevel: result === 'won' ? Math.max(p.games.bestWinLevel, level) : p.games.bestWinLevel,
        },
      })),
      recordReview: () => update(p => ({ ...p, reviews: p.reviews + 1 })),
      unlock: ids => update(p => {
        const a = { ...p.achievements };
        for (const id of ids) a[id] ??= Date.now();
        return { ...p, achievements: a };
      }),
      resetProgress: () => update(p => ({ ...newProfile(p.id, p.name), level: p.level, levelChosen: p.levelChosen })),
      addProfile: name => {
        const id = 'p' + Date.now().toString(36);
        set(s => ({ profiles: { ...s.profiles, [id]: newProfile(id, name.trim() || 'לומד חדש') }, activeId: id }));
        return id;
      },
      switchProfile: id => { if (get().profiles[id]) set({ activeId: id }); },
      renameProfile: (id, name) => set(s => ({ profiles: { ...s.profiles, [id]: { ...s.profiles[id], name: name.trim() || s.profiles[id].name } } })),
      deleteProfile: id => set(s => {
        const rest = { ...s.profiles };
        delete rest[id];
        if (!Object.keys(rest).length) rest.default = newProfile('default', 'אני');
        return { profiles: rest, activeId: s.activeId === id ? Object.keys(rest)[0] : s.activeId };
      }),
      importProfiles: data => {
        const d = data as { app?: string; profiles?: Record<string, Profile> };
        if (d?.app !== 'chess-academy' || !d.profiles || typeof d.profiles !== 'object') return false;
        const clean: Record<string, Profile> = {};
        for (const [id, p] of Object.entries(d.profiles)) if (p && typeof p.name === 'string') clean[id] = upgrade({ ...p, id });
        if (!Object.keys(clean).length) return false;
        set(s => ({ profiles: { ...s.profiles, ...clean }, activeId: Object.keys(clean)[0] }));
        return true;
      },
    };
  },
  {
    name: 'chess-academy.progress', storage, version: 2,
    migrate: (state) => {
      const s = state as { activeId: string; profiles: Record<string, Profile> };
      for (const id of Object.keys(s.profiles ?? {})) s.profiles[id] = upgrade(s.profiles[id]);
      return s as never;
    },
  },
));

export const useProfile = () => useProgress(s => s.profiles[s.activeId]);
export const useLevel = () => useProgress(s => s.profiles[s.activeId].level);

export function exportProgress(): string {
  const { profiles } = useProgress.getState();
  return JSON.stringify({ app: 'chess-academy', version: 2, exportedAt: new Date().toISOString(), profiles }, null, 1);
}

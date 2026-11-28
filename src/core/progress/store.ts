/**
 * Learner progress, per profile (multiple profiles on one device are supported by the
 * data model; the profile switcher UI comes with the progress phase).
 * Stored locally only – nothing leaves the device.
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

export interface Profile {
  id: string;
  name: string;
  level: LevelId;
  levelChosen: boolean;
  lessons: Record<string, LessonRecord>;
  /** Mistakes per topic – the basis for "topics you find hard". */
  topicMistakes: Partial<Record<Topic, number>>;
  points: number;
  last?: { lessonId: string; step: number; at: number };
}

interface ProgressState {
  activeId: string;
  profiles: Record<string, Profile>;
  setLevel: (level: LevelId) => void;
  saveStep: (lessonId: string, step: number) => void;
  completeLesson: (lessonId: string, stars: 1 | 2 | 3, mistakes: number, topics: Topic[], points: number) => void;
  addTopicMistake: (topics: Topic[]) => void;
  resetProgress: () => void;
}

const newProfile = (id: string, name: string): Profile => ({ id, name, level: 1, levelChosen: false, lessons: {}, topicMistakes: {}, points: 0 });

const storage = createJSONStorage(() => {
  try { localStorage.setItem('__p', '1'); localStorage.removeItem('__p'); return localStorage; }
  catch { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: k => void m.delete(k) }; }
});

export const useProgress = create<ProgressState>()(persist(
  (set) => {
    const update = (fn: (p: Profile) => Profile) => set(s => ({ profiles: { ...s.profiles, [s.activeId]: fn(s.profiles[s.activeId]) } }));
    return {
      activeId: 'default',
      profiles: { default: newProfile('default', 'אני') },
      setLevel: level => update(p => ({ ...p, level, levelChosen: true })),
      saveStep: (lessonId, step) => update(p => {
        const rec = p.lessons[lessonId] ?? { completed: false, stars: 0, bestMistakes: 999, attempts: 0, lastStep: 0, updatedAt: 0 };
        return { ...p, lessons: { ...p.lessons, [lessonId]: { ...rec, lastStep: step, updatedAt: Date.now() } }, last: { lessonId, step, at: Date.now() } };
      }),
      completeLesson: (lessonId, stars, mistakes, _topics, points) => update(p => {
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
          last: undefined,
        };
      }),
      addTopicMistake: topics => update(p => {
        const tm = { ...p.topicMistakes };
        for (const t of topics) tm[t] = (tm[t] ?? 0) + 1;
        return { ...p, topicMistakes: tm };
      }),
      resetProgress: () => update(p => ({ ...newProfile(p.id, p.name), level: p.level, levelChosen: p.levelChosen })),
    };
  },
  { name: 'chess-academy.progress', storage, version: 1 },
));

export const useProfile = () => useProgress(s => s.profiles[s.activeId]);
export const useLevel = () => useProgress(s => s.profiles[s.activeId].level);

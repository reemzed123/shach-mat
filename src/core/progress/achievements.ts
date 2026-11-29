/**
 * Ranks, achievements, the daily challenge and recommendations – pure functions of a Profile
 * and the course catalogue, so they are easy to test and to extend.
 */
import type { Course, Lesson, MovesStep, Topic } from '../lessons/types';
import type { LevelId } from '../engine/strength';
import type { Profile } from './store';

// ---------------------------------------------------------------- ranks

export const RANKS = [
  { id: 'pawn', name: 'רגלי', icon: 'wP', min: 0 },
  { id: 'knight', name: 'פרש', icon: 'wN', min: 100 },
  { id: 'bishop', name: 'רץ', icon: 'wB', min: 250 },
  { id: 'rook', name: 'צריח', icon: 'wR', min: 500 },
  { id: 'queen', name: 'מלכה', icon: 'wQ', min: 900 },
  { id: 'king', name: 'מלך', icon: 'wK', min: 1500 },
] as const;

export function rankOf(points: number) {
  let i = 0;
  while (i + 1 < RANKS.length && points >= RANKS[i + 1].min) i++;
  const cur = RANKS[i], next = RANKS[i + 1];
  return { rank: cur, next, progress: next ? (points - cur.min) / (next.min - cur.min) : 1 };
}

// ---------------------------------------------------------------- achievements

export interface Achievement { id: string; title: string; description: string; icon: string; test: (p: Profile, courses: Course[]) => boolean }

const done = (p: Profile) => Object.values(p.lessons).filter(l => l.completed);
const courseDone = (id: string) => (p: Profile, courses: Course[]) => {
  const c = courses.find(x => x.id === id);
  return !!c && c.lessons.every(l => p.lessons[l.id]?.completed);
};

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-lesson', title: 'הצעד הראשון', description: 'סיימת שיעור ראשון.', icon: '🎓', test: p => done(p).length >= 1 },
  { id: 'five-lessons', title: 'תלמיד חרוץ', description: 'סיימת 5 שיעורים.', icon: '📚', test: p => done(p).length >= 5 },
  { id: 'fifteen-lessons', title: 'תולעת שחמט', description: 'סיימת 15 שיעורים.', icon: '🏅', test: p => done(p).length >= 15 },
  { id: 'perfect-three', title: 'בלי טעויות', description: 'קיבלת 3 כוכבים ב-3 שיעורים.', icon: '⭐', test: p => done(p).filter(l => l.stars === 3).length >= 3 },
  { id: 'basics-done', title: 'יודע את הכללים', description: 'סיימת את כל "יסודות השחמט".', icon: '♟', test: courseDone('basics') },
  { id: 'thinking-done', title: 'חושב קדימה', description: 'סיימת את כל "חשיבה ותכנון".', icon: '🧠', test: courseDone('thinking') },
  { id: 'tactics-done', title: 'טקטיקן', description: 'סיימת את כל "טקטיקות".', icon: '⚔', test: courseDone('tactics') },
  { id: 'scenarios-three', title: 'פותר בעיות', description: 'השלמת 3 תרחישים.', icon: '🧩', test: p => Object.entries(p.lessons).filter(([id, l]) => id.startsWith('scenarios.') && l.completed).length >= 3 },
  { id: 'first-game', title: 'למשחק!', description: 'סיימת משחק ראשון מול המחשב.', icon: '♞', test: p => p.games.played >= 1 },
  { id: 'first-win', title: 'ניצחון ראשון', description: 'ניצחת את המחשב.', icon: '🏆', test: p => p.games.won >= 1 },
  { id: 'win-level3', title: 'עולה שלב', description: 'ניצחת את המחשב ברמה 3 ומעלה.', icon: '🚀', test: p => p.games.bestWinLevel >= 3 },
  { id: 'win-level5', title: 'אלוף', description: 'ניצחת את המחשב ברמה 5 ומעלה.', icon: '👑', test: p => p.games.bestWinLevel >= 5 },
  { id: 'first-review', title: 'לומד מטעויות', description: 'ניתחת משחק עם המורה.', icon: '🔍', test: p => p.reviews >= 1 },
  { id: 'daily-3', title: 'שלושה ימים ברצף', description: 'פתרת את האתגר היומי 3 ימים ברצף.', icon: '🔥', test: p => p.daily.best >= 3 },
  { id: 'daily-7', title: 'שבוע של שחמט', description: 'פתרת את האתגר היומי 7 ימים ברצף.', icon: '📅', test: p => p.daily.best >= 7 },
];

/** Achievements whose condition holds but which are not yet recorded. */
export function newlyEarned(p: Profile, courses: Course[]): Achievement[] {
  return ACHIEVEMENTS.filter(a => !p.achievements[a.id] && a.test(p, courses));
}

// ---------------------------------------------------------------- daily challenge

/** Small deterministic hash of a string (FNV-1a). */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** The pool: every single-solution move exercise suitable for the learner's level. */
export function dailyPool(courses: Course[], level: LevelId): { lesson: Lesson; step: MovesStep }[] {
  const out: { lesson: Lesson; step: MovesStep }[] = [];
  for (const c of courses) for (const l of c.lessons) {
    if (level < l.levels[0] || level > l.levels[1]) continue;
    for (const s of l.steps) if (s.type === 'moves') out.push({ lesson: l, step: s });
  }
  return out;
}

/** Today's challenge as a one-step lesson (same exercise for the whole day). */
export function dailyChallenge(courses: Course[], level: LevelId, date: string): Lesson | null {
  const pool = dailyPool(courses, level);
  if (!pool.length) return null;
  const { lesson, step } = pool[hash(`${date}|${level}`) % pool.length];
  return {
    id: `daily.${date}`,
    course: lesson.course,
    title: 'האתגר היומי',
    summary: `מתוך השיעור "${lesson.title}"`,
    levels: [level, level],
    topics: lesson.topics,
    icon: lesson.icon,
    steps: [{ ...step, title: step.title ? `האתגר היומי: ${step.title}` : 'האתגר היומי' }],
  };
}

// ---------------------------------------------------------------- recommendations

export const TOPIC_NAME: Record<Topic, string> = {
  board: 'הכרת הלוח', pieces: 'תנועת הכלים', values: 'ערך הכלים', capture: 'אכילה והגנה', check: 'שח ומט',
  'special-moves': 'מהלכים מיוחדים', draw: 'תיקו', threats: 'זיהוי איומים', 'candidate-moves': 'בחירת מהלך',
  planning: 'תכנון', tactics: 'טקטיקות', strategy: 'אסטרטגיה', endgame: 'סופי משחק',
};

/** Topics with the most mistakes (at least `min`), hardest first. */
export function weakTopics(p: Profile, min = 3): { topic: Topic; mistakes: number }[] {
  return (Object.entries(p.topicMistakes) as [Topic, number][])
    .filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([topic, mistakes]) => ({ topic, mistakes }));
}

/** Lessons to practise a topic: unfinished first, then ones with fewer than 3 stars. */
export function lessonsForTopic(p: Profile, courses: Course[], topic: Topic): Lesson[] {
  const all = courses.flatMap(c => c.lessons).filter(l => l.topics.includes(topic) && p.level >= l.levels[0] && p.level <= l.levels[1]);
  return [...all.filter(l => !p.lessons[l.id]?.completed), ...all.filter(l => p.lessons[l.id]?.completed && p.lessons[l.id].stars < 3)].slice(0, 2);
}

/** The next lesson to take: first unfinished lesson that fits the level, in course order. */
export function nextRecommended(p: Profile, courses: Course[]): Lesson | undefined {
  const order: Course['id'][] = ['basics', 'thinking', 'tactics', 'openings', 'scenarios'];
  for (const id of order) {
    const c = courses.find(x => x.id === id);
    const l = c?.lessons.find(x => !p.lessons[x.id]?.completed && p.level >= x.levels[0] && p.level <= x.levels[1]);
    if (l) return l;
  }
  return undefined;
}

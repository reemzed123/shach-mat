/**
 * Course catalogue. To add a lesson: create a data file in ./lessons and list it here.
 * tests/lessons.test.ts validates every lesson automatically.
 */
import type { Course, CourseId, Lesson } from '../core/lessons/types';
import { basicsBoard } from './lessons/basics-board';
import { basicsRook } from './lessons/basics-rook';
import { basicsBishop } from './lessons/basics-bishop';
import { basicsQueen } from './lessons/basics-queen';
import { basicsKing } from './lessons/basics-king';
import { basicsKnight } from './lessons/basics-knight';
import { thinkingThreats } from './lessons/thinking-threats';
import { thinkingCandidates } from './lessons/thinking-candidates';
import { thinkingTwoMoves } from './lessons/thinking-two-moves';
import { thinkingPlan } from './lessons/thinking-plan';
import { tacticsFork } from './lessons/tactics-fork';

export const COURSES: Course[] = [
  {
    id: 'basics', title: 'יסודות השחמט', icon: 'wP',
    description: 'הלוח, הכלים ואיך כל אחד מהם זז. שלב אחר שלב, עם משחקים קטנים.',
    lessons: [basicsBoard, basicsRook, basicsBishop, basicsQueen, basicsKing, basicsKnight],
  },
  {
    id: 'thinking', title: 'חשיבה ותכנון', icon: 'wN',
    description: 'מה היריב רוצה? איך בוחרים מהלך? איך מתכננים כמה מהלכים קדימה?',
    lessons: [thinkingThreats, thinkingCandidates, thinkingTwoMoves, thinkingPlan],
  },
  {
    id: 'tactics', title: 'טקטיקות', icon: 'wB',
    description: 'מזלג, ריתוק, שיפוד ועוד: מהלכים שזוכים בחומר או נותנים מט.',
    lessons: [tacticsFork],
  },
];

export const ALL_LESSONS: Lesson[] = COURSES.flatMap(c => c.lessons);

export const getCourse = (id: string) => COURSES.find(c => c.id === id);
export const getLesson = (id: string) => ALL_LESSONS.find(l => l.id === id);

export const courseHref = (id: CourseId) => `#/learn/${id}`;
export const lessonHref = (id: string, step?: number) => `#/lesson/${id}${step ? `/${step}` : ''}`;

/** Next lesson in the same course, if any. */
export function nextLesson(id: string): Lesson | undefined {
  const l = getLesson(id);
  if (!l) return undefined;
  const list = getCourse(l.course)!.lessons;
  return list[list.indexOf(l) + 1];
}

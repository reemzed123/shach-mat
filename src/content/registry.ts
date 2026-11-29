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
import { basicsPawn } from './lessons/basics-pawn';
import { basicsValues } from './lessons/basics-values';
import { basicsCapture } from './lessons/basics-capture';
import { basicsCheck } from './lessons/basics-check';
import { basicsCastling } from './lessons/basics-castling';
import { basicsEnPassant } from './lessons/basics-en-passant';
import { basicsPromotion } from './lessons/basics-promotion';
import { basicsDraw } from './lessons/basics-draw';
import { thinkingThreats } from './lessons/thinking-threats';
import { thinkingCandidates } from './lessons/thinking-candidates';
import { thinkingTwoMoves } from './lessons/thinking-two-moves';
import { thinkingPlan } from './lessons/thinking-plan';
import { tacticsFork } from './lessons/tactics-fork';
import { tacticsPin } from './lessons/tactics-pin';
import { tacticsMate2 } from './lessons/tactics-mate2';
import { practiceMate1 } from './lessons/practice-mate1';
import { openingItalian } from './lessons/opening-italian';
import { SCENARIOS } from './lessons/scenarios';
import { tacticsDiscovered } from './lessons/tactics-discovered';
import { tacticsRemoveDefender } from './lessons/tactics-remove-defender';
import { practiceTactics } from './lessons/practice-tactics';
import { openingRuy } from './lessons/opening-ruy';
import { openingQueensGambit } from './lessons/opening-queens-gambit';
import { openingSicilian } from './lessons/opening-sicilian';
import { openingFrench } from './lessons/opening-french';
import { openingCaroKann } from './lessons/opening-caro-kann';

export const COURSES: Course[] = [
  {
    id: 'basics', title: 'יסודות השחמט', icon: 'wP',
    description: 'הלוח, הכלים ואיך כל אחד מהם זז. שלב אחר שלב, עם משחקים קטנים.',
    lessons: [basicsBoard, basicsRook, basicsBishop, basicsQueen, basicsKing, basicsKnight, basicsPawn, basicsValues, basicsCapture, basicsCheck, basicsCastling, basicsEnPassant, basicsPromotion, basicsDraw],
  },
  {
    id: 'thinking', title: 'חשיבה ותכנון', icon: 'wN',
    description: 'מה היריב רוצה? איך בוחרים מהלך? איך מתכננים כמה מהלכים קדימה?',
    lessons: [thinkingThreats, thinkingCandidates, thinkingTwoMoves, thinkingPlan],
  },
  {
    id: 'tactics', title: 'טקטיקות', icon: 'wB',
    description: 'מזלג, ריתוק, שיפוד ועוד: מהלכים שזוכים בחומר או נותנים מט.',
    lessons: [practiceMate1, tacticsFork, tacticsPin, tacticsDiscovered, tacticsRemoveDefender, tacticsMate2, practiceTactics],
  },
  {
    id: 'openings', title: 'פתיחות', icon: 'wQ',
    description: 'הרעיונות שמאחורי מהלכי הפתיחה: מרכז, פיתוח והצרחה. כולל הסתעפויות, תרגול ומשחק מול המחשב.',
    lessons: [openingItalian, openingRuy, openingQueensGambit, openingSicilian, openingFrench, openingCaroKann],
  },
  {
    id: 'scenarios', title: 'תרחישים ועמדות', icon: 'wR',
    description: 'עמדות מוכנות: התקפה, הגנה, ניצול יתרון, הצלת תיקו וסופי משחק. משחקים מול המחשב עד שהמשימה מושגת.',
    lessons: SCENARIOS,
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

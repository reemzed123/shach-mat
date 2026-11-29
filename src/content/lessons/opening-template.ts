/**
 * Opening lesson template. Every opening is taught the same way:
 *   idea → main line with the reason for each move → key question → branches →
 *   choose a plan (pros/cons, shown on the board) → practice the learner's moves → play on vs the computer.
 * The learner can play either colour (`side`).
 */
import type { ChoiceStep, DemoStep, LText, LearnerPly, Lesson, PlanStep } from '../../core/lessons/types';
import type { LevelId } from '../../core/engine/strength';
import type { BoardMarks } from '../../core/chess/marks';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface OpeningSpec {
  id: string;
  title: string;
  summary: string;
  levels: [LevelId, LevelId];
  side: 'w' | 'b';
  icon: string;
  prerequisites?: string[];
  idea: LText;
  ideaMarks?: BoardMarks;
  main: { san: string; text?: LText; marks?: BoardMarks }[];
  question: Omit<ChoiceStep, 'type'>;
  branches: { title: string; fen: string; text: LText; moves: DemoStep['moves'] }[];
  plan: Omit<PlanStep, 'type'>;
  /** `fen` defaults to the start position (use the position after White's first move when the learner is Black). */
  practice: { fen?: string; prompt: LText; line: LearnerPly[]; success: LText };
  playout: { fen: string; moves: number; prompt?: LText };
}

export function openingLesson(s: OpeningSpec): Lesson {
  const orientation: 'white' | 'black' = s.side === 'w' ? 'white' : 'black';
  return {
    id: `openings.${s.id}`,
    course: 'openings',
    title: s.title,
    summary: s.summary,
    levels: s.levels,
    topics: ['strategy'],
    prerequisites: s.prerequisites ?? ['openings.italian'],
    icon: s.icon,
    steps: [
      { type: 'explain', title: 'הרעיון', fen: START_FEN, orientation, text: s.idea, marks: s.ideaMarks },
      { type: 'demo', title: 'המהלכים, ולמה', fen: START_FEN, orientation, text: 'לחץ "הצג את המהלך". לכל מהלך יש סיבה.', moves: s.main },
      { type: 'choice', orientation, ...s.question },
      ...s.branches.map(b => ({ type: 'demo' as const, title: b.title, fen: b.fen, orientation, text: b.text, moves: b.moves })),
      { type: 'plan', orientation, ...s.plan },
      { type: 'moves', title: 'שחק את הפתיחה בעצמך', fen: s.practice.fen ?? START_FEN, orientation, prompt: s.practice.prompt, line: s.practice.line, success: s.practice.success },
      {
        type: 'playout',
        title: 'שחק מול המחשב',
        fen: s.playout.fen,
        orientation,
        prompt: s.playout.prompt ?? { k: `עכשיו נגד המחשב! שחק ${s.playout.moves} מהלכים בלי לאבד כלים.`, m: `המשך מהעמדה ${s.playout.moves} מהלכים מול המחשב, בלי להפסיד חומר.` },
        goal: { kind: 'survive', moves: s.playout.moves },
        success: { k: 'כל הכבוד! שיחקת את הפתיחה בלי לאבד כלים.', m: 'השלמת את הפתיחה בהצלחה.' },
        fail: { k: 'איבדת כלי. נסה שוב, ולפני כל מהלך בדוק מה היריב מאיים.', m: 'הפסד חומר. נסה שוב ובדוק את איומי היריב.' },
      },
    ],
  };
}

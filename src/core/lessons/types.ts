/**
 * Lesson & exercise schema. Lessons are pure data (src/content/...); the runner and the UI
 * interpret them. Adding a lesson never requires code changes – only a new data file that
 * passes the content validation tests (tests/content.test.ts).
 *
 * Text markup (rendered by RichText, spoken by richTextToSpeech):
 *   {e4} → Hebrew square "ה4"   {w:Nf3} / {b:Nf6} → move in Hebrew figurine notation   **bold**
 */
import type { BoardMarks } from '../chess/marks';
import type { LevelId } from '../engine/strength';

/**
 * Text adapted to the learner's level. A plain string is used for all levels.
 *   k – levels 1–2 (young children: short, concrete, warm)
 *   m – levels 3–4 (concepts named, one reason)
 *   a – levels 5–6 (precise terminology, concise)
 * Missing variants fall back to the nearest simpler/more detailed one.
 */
export type LText = string | { k: string; m?: string; a?: string } | { k?: string; m: string; a?: string } | { k?: string; m?: string; a: string };

interface StepBase {
  /** Short title shown above the step (optional). */
  title?: string;
  marks?: BoardMarks;
  orientation?: 'white' | 'black';
}

/** Text with an optional (static) position. */
export interface ExplainStep extends StepBase {
  type: 'explain';
  fen?: string;
  text: LText;
}

/** Moves are played one by one by the learner pressing "next"; each can carry text and marks. */
export interface DemoStep extends StepBase {
  type: 'demo';
  fen: string;
  text: LText;
  moves: { san: string; text?: LText; marks?: BoardMarks }[];
}

/** Click squares: all squares in `answer` must be found; clicking others gives feedback. */
export interface SquaresStep extends StepBase {
  type: 'squares';
  fen: string;
  prompt: LText;
  answer: string[];
  success: LText;
  /** Feedback for specific wrong squares; `default` otherwise. */
  wrong?: Record<string, LText> & { default?: LText };
}

/** Multiple choice. `fen` optional. At least one option is correct. */
export interface ChoiceStep extends StepBase {
  type: 'choice';
  fen?: string;
  prompt: LText;
  options: { text: LText; correct?: boolean; feedback: LText; marks?: BoardMarks }[];
}

/** A learner ply inside a move sequence. */
export interface LearnerPly {
  /** Accepted moves in SAN (check/mate suffixes are ignored when comparing). */
  accept?: string[];
  /** Or accept any move with this property. */
  acceptAny?: 'mate' | 'check' | 'capture';
  /** Specific feedback for tempting wrong moves (SAN without +/#). */
  feedback?: Record<string, LText>;
  /** Feedback for any other wrong move. */
  wrong?: LText;
  /** Shown after the correct move. */
  after?: LText;
  /** Opponent's reply (SAN), played automatically after a correct move. */
  reply?: string;
  /** Text shown after the reply (e.g. "now the knight attacks two pieces…"). */
  afterReply?: LText;
  hints?: LText[];
  marksAfter?: BoardMarks;
}

/** One or more learner moves, with scripted opponent replies – tactics, plans of 2–5 moves. */
export interface MovesStep extends StepBase {
  type: 'moves';
  fen: string;
  prompt: LText;
  line: LearnerPly[];
  success: LText;
}

/**
 * Mini-game: move your piece(s) to collect all target squares (stars) or capture all
 * target pieces. The opponent does not move. Positions may omit kings.
 */
export interface CollectStep extends StepBase {
  type: 'collect';
  fen: string;
  prompt: LText;
  /** Squares to reach. Black pieces standing on them are captured; empty ones show a star. */
  targets: string[];
  /** Optional move budget for a "par" challenge (stars are still collected beyond it). */
  par?: number;
  success: LText;
}

/** Choose a plan; each option shows its pros and cons, and can be shown on the board. */
export interface PlanStep extends StepBase {
  type: 'plan';
  fen: string;
  prompt: LText;
  options: {
    title: LText;
    verdict: 'best' | 'good' | 'weak' | 'bad';
    /** SAN sequence illustrating the plan (both sides). */
    line?: string[];
    pros: LText[];
    cons: LText[];
    summary: LText;
  }[];
}

export type PlayoutGoal =
  | { kind: 'mate'; within?: number }            // learner gives mate (within N of their moves)
  | { kind: 'promote' }                           // learner promotes a pawn
  | { kind: 'draw' }                              // game ends in a draw (or `survive` moves pass)
  | { kind: 'survive'; moves: number }            // avoid being mated / losing big material for N moves
  | { kind: 'win-material'; amount: number; within: number };

/** Play from the position against the computer until the goal is reached or failed. */
export interface PlayoutStep extends StepBase {
  type: 'playout';
  fen: string;
  prompt: LText;
  goal: PlayoutGoal;
  /** Computer strength for this exercise (defaults to the learner's level). */
  level?: LevelId;
  success: LText;
  fail: LText;
}

export type Step = ExplainStep | DemoStep | SquaresStep | ChoiceStep | MovesStep | CollectStep | PlanStep | PlayoutStep;

export type Topic =
  | 'board' | 'pieces' | 'values' | 'capture' | 'check' | 'special-moves' | 'draw'
  | 'threats' | 'candidate-moves' | 'planning' | 'tactics' | 'strategy' | 'endgame';

export interface Lesson {
  id: string;
  course: CourseId;
  title: string;
  /** One line shown on the lesson card. */
  summary: string;
  /** Minimum and maximum learner level the lesson is meant for. */
  levels: [LevelId, LevelId];
  topics: Topic[];
  /** Lesson ids recommended before this one (not enforced, shown as advice). */
  prerequisites?: string[];
  /** Representative piece for the card icon, e.g. "wR". */
  icon: string;
  steps: Step[];
}

export type CourseId = 'basics' | 'thinking' | 'tactics' | 'strategy' | 'openings' | 'scenarios';

export interface Course {
  id: CourseId;
  title: string;
  description: string;
  icon: string;
  lessons: Lesson[];
}

export const isTask = (s: Step) => s.type !== 'explain' && s.type !== 'demo';

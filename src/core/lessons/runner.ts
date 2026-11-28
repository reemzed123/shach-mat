/**
 * Pure lesson logic: text selection by level, move checking, mini-game state, playout goals.
 * No UI here – everything is unit-tested.
 */
import { Chess, type Move, type Color } from 'chess.js';
import type { LevelId } from '../engine/strength';
import type { CollectStep, LText, LearnerPly, PlayoutGoal } from './types';
import { material } from '../analysis/safety';

// ---------------------------------------------------------------- text

const ORDER: Record<'k' | 'm' | 'a', ('k' | 'm' | 'a')[]> = { k: ['k', 'm', 'a'], m: ['m', 'k', 'a'], a: ['a', 'm', 'k'] };

export function band(level: LevelId): 'k' | 'm' | 'a' {
  return level <= 2 ? 'k' : level <= 4 ? 'm' : 'a';
}

/** Picks the text variant for the learner's level (falls back to the nearest variant). */
export function pickText(t: LText | undefined, level: LevelId): string {
  if (t === undefined) return '';
  if (typeof t === 'string') return t;
  for (const b of ORDER[band(level)]) { const v = t[b]; if (v) return v; }
  return '';
}

// ---------------------------------------------------------------- positions

/** Loads a lesson FEN. Kingless positions (mini-games, piece demos) are allowed. */
export function loadPosition(fen: string): Chess {
  try { return new Chess(fen); } catch { return new Chess(fen, { skipValidation: true }); }
}

export const hasBothKings = (c: Chess) => c.findPiece({ type: 'k', color: 'w' }).length === 1 && c.findPiece({ type: 'k', color: 'b' }).length === 1;

/** Plays a SAN move on a copy; returns the new position and the move (throws if illegal). */
export function playSan(c: Chess, san: string): { pos: Chess; move: Move } {
  const pos = loadPosition(c.fen());
  const move = pos.move(san);
  return { pos, move };
}

// ---------------------------------------------------------------- learner moves

export const stripSan = (san: string) => san.replace(/[+#!?]+$/, '');

export interface MoveVerdict { ok: boolean; feedback?: LText }

/** Checks a learner move against a ply specification. `move` was already played legally. */
export function judgeMove(ply: LearnerPly, move: Move, after: Chess): MoveVerdict {
  const san = stripSan(move.san);
  if (ply.accept?.some(a => stripSan(a) === san)) return { ok: true };
  if (ply.acceptAny === 'mate' && after.isCheckmate()) return { ok: true };
  if (ply.acceptAny === 'check' && after.inCheck()) return { ok: true };
  if (ply.acceptAny === 'capture' && move.captured) return { ok: true };
  return { ok: false, feedback: ply.feedback?.[san] ?? ply.wrong };
}

// ---------------------------------------------------------------- collect mini-game

export interface CollectState { fen: string; remaining: string[]; moves: number }

export function collectStart(step: CollectStep): CollectState {
  return { fen: step.fen, remaining: [...step.targets], moves: 0 };
}

/** Legal destinations for the learner's pieces (always White to move; the other side passes). */
export function collectDests(state: CollectState): Map<string, string[]> {
  const c = new Chess(withTurn(state.fen, 'w'), { skipValidation: true });
  const dests = new Map<string, string[]>();
  for (const m of c.moves({ verbose: true })) {
    if (m.color !== 'w') continue;
    (dests.get(m.from) ?? dests.set(m.from, []).get(m.from)!).push(m.to);
  }
  return dests;
}

export function collectMove(state: CollectState, from: string, to: string): CollectState | null {
  const c = new Chess(withTurn(state.fen, 'w'), { skipValidation: true });
  let m: Move;
  try { m = c.move({ from, to, promotion: 'q' }); } catch { return null; }
  return {
    fen: withTurn(c.fen(), 'w'),
    remaining: state.remaining.filter(sq => sq !== m.to),
    moves: state.moves + 1,
  };
}

function withTurn(fen: string, turn: Color): string {
  const p = fen.split(' ');
  p[1] = turn;
  p[3] = '-'; // no en passant in mini-games
  return p.join(' ');
}

// ---------------------------------------------------------------- playout goals

export type GoalStatus = 'ongoing' | 'success' | 'fail';

export interface PlayoutContext {
  learner: Color;
  /** Learner moves made so far. */
  learnerMoves: number;
  startMaterialDiff: number; // White-minus-Black at the start
}

/** Evaluates a playout goal after any move. */
export function goalStatus(goal: PlayoutGoal, pos: Chess, ctx: PlayoutContext, lastMove?: Move): GoalStatus {
  const sign = ctx.learner === 'w' ? 1 : -1;
  const gain = sign * (material(pos).diff - ctx.startMaterialDiff);
  const mated = pos.isCheckmate();
  const learnerMated = mated && pos.turn() === ctx.learner;
  const opponentMated = mated && pos.turn() !== ctx.learner;
  const drawn = pos.isDraw() || pos.isStalemate();

  switch (goal.kind) {
    case 'mate':
      if (opponentMated) return 'success';
      if (learnerMated || drawn) return 'fail';
      if (goal.within && ctx.learnerMoves >= goal.within) return 'fail';
      return 'ongoing';
    case 'promote':
      if (lastMove?.promotion && lastMove.color === ctx.learner) return 'success';
      if (learnerMated || drawn) return 'fail';
      // the opponent queened or the learner has no pawns left
      if (lastMove?.promotion && lastMove.color !== ctx.learner) return 'fail';
      if (!pos.findPiece({ type: 'p', color: ctx.learner }).length) return 'fail';
      return 'ongoing';
    case 'draw':
      if (drawn) return 'success';
      if (mated) return learnerMated ? 'fail' : 'success';
      return 'ongoing';
    case 'survive':
      if (learnerMated || gain <= -3) return 'fail';
      if (opponentMated || drawn || ctx.learnerMoves >= goal.moves) return 'success';
      return 'ongoing';
    case 'win-material':
      if (opponentMated || gain >= goal.amount) return 'success';
      if (learnerMated || drawn || ctx.learnerMoves >= goal.within) return 'fail';
      return 'ongoing';
  }
}

/**
 * Stars for a finished lesson: 3 with at most one mistake (trying is part of learning),
 * 2 with up to four, else 1. Revealing a full solution caps the result at 2.
 */
export function starsFor(mistakes: number, usedSolution: boolean): 1 | 2 | 3 {
  const s = mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1;
  return (usedSolution ? Math.min(s, 2) : s) as 1 | 2 | 3;
}

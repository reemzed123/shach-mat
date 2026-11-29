/**
 * Orchestration: runs the engine for the tutor and produces MoveReviews, opponent threats,
 * and whole-game reviews. Uses its own engine instance so analysis never delays the opponent.
 */
import { Chess, type Color, type Move } from 'chess.js';
import { Engine } from '../engine/engine';
import { negate, scoreToCp, winPercent, type PvLine, type Score } from '../engine/uci';
import { classifyMove, type MoveReview, type Quality } from './classify';
import { nullMoveFen, opp, uciMove, forkTargets } from '../analysis/facts';
import { PIECE_VALUE } from '../analysis/safety';
import type { PieceSymbol, Square } from 'chess.js';

let tutorEngine: Engine | null = null;
export function getTutorEngine(): Engine {
  if (!tutorEngine) tutorEngine = new Engine();
  return tutorEngine;
}

const cache = new Map<string, PvLine[]>();
const key = (startFen: string, moves: string[], depth: number) => `${depth}|${startFen}|${moves.join(' ')}`;

/** Engine lines for a position given as start FEN + moves (full history for repetition). */
export async function analyse(engine: Engine, startFen: string, moves: string[], depth = 12, multipv = 1): Promise<PvLine[]> {
  const k = key(startFen, moves, depth) + `|${multipv}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const res = await engine.search({ startFen, moves, depth, multipv });
  if (cache.size > 400) cache.clear();
  cache.set(k, res.lines);
  return res.lines;
}

function replay(startFen: string, moves: string[]): { chess: Chess; history: Move[] } {
  const chess = new Chess(startFen);
  const history: Move[] = [];
  for (const u of moves) { const m = uciMove(chess, u); if (!m) throw new Error('illegal move in history: ' + u); history.push(m); }
  return { chess, history };
}

/** Reviews the move `uci` played after `moves` from `startFen`. */
export async function reviewMove(engine: Engine, startFen: string, moves: string[], uci: string, depth = 12): Promise<MoveReview> {
  const { chess, history } = replay(startFen, moves);
  const fenBefore = chess.fen();
  const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const before = await analyse(engine, startFen, moves, depth);
  const after = chess.isGameOver() ? [] : await analyse(engine, startFen, [...moves, uci], depth);
  return classifyMove({ fenBefore, move, before, after, moverHistory: history.filter(m => m.color === move.color) });
}

// ---------------------------------------------------------------- opponent threat (null move)

export interface Threat {
  move: string;            // SAN, played by the opponent if it were their turn
  uci: string;
  kind: 'mate' | 'capture' | 'fork' | 'other';
  mateIn?: number;
  target?: PieceSymbol;
  targetSquare?: Square;
  forkTargets?: Square[];
  gainCp: number;          // how much better the opponent would stand if they could move again
}

/**
 * What would the opponent do if it were their move again? A threat is reported only when
 * moving twice would improve their position by at least `minGain` centipawns, or give mate.
 */
export async function opponentThreat(engine: Engine, startFen: string, moves: string[], depth = 10, minGain = 150): Promise<Threat | null> {
  const { chess } = replay(startFen, moves);
  if (chess.isGameOver()) return null;
  const nfen = nullMoveFen(chess.fen());
  if (!nfen) return null;
  const now = (await analyse(engine, startFen, moves, depth))[0];
  const passed = (await analyse(engine, nfen, [], depth))[0];
  if (!now || !passed?.pv.length) return null;
  // both scores from the opponent's point of view
  const oppNow: Score = negate(now.score);
  const oppPassed: Score = passed.score;
  const gain = scoreToCp(oppPassed) - scoreToCp(oppNow);
  const isMate = oppPassed.mate !== undefined && oppPassed.mate > 0;
  if (!isMate && (gain < minGain || winPercent(oppPassed) - winPercent(oppNow) < 8)) return null;

  const c = new Chess(nfen);
  const m = uciMove(c, passed.pv[0]);
  if (!m) return null;
  const t: Threat = { move: m.san, uci: passed.pv[0], kind: 'other', gainCp: gain };
  if (isMate) { t.kind = 'mate'; t.mateIn = oppPassed.mate; }
  else if (m.captured && PIECE_VALUE[m.captured] >= 1) { t.kind = 'capture'; t.target = m.captured; t.targetSquare = m.to; }
  else { const f = forkTargets(c, m.to); if (f.length >= 2) { t.kind = 'fork'; t.forkTargets = f; } }
  return t;
}

// ---------------------------------------------------------------- whole game

export interface GameReview {
  reviews: (MoveReview & { ply: number })[];
  accuracy: Record<Color, number>;
  counts: Record<Color, Record<Quality, number>>;
}

/** Per-move accuracy from win% loss – the formula published by Lichess. */
export const moveAccuracy = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

export async function reviewGame(engine: Engine, startFen: string, moves: string[], sides: Color[], depth = 11,
  onProgress?: (done: number, total: number) => void, cancelled?: () => boolean): Promise<GameReview> {
  const { history } = replay(startFen, moves);
  const reviews: GameReview['reviews'] = [];
  const total = history.filter(m => sides.includes(m.color)).length;
  for (let i = 0; i < history.length; i++) {
    if (cancelled?.()) break;
    if (!sides.includes(history[i].color)) continue;
    const r = await reviewMove(engine, startFen, moves.slice(0, i), moves[i], depth);
    reviews.push({ ...r, ply: i + 1 });
    onProgress?.(reviews.length, total);
  }
  const empty = (): Record<Quality, number> => ({ best: 0, excellent: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 });
  const counts: GameReview['counts'] = { w: empty(), b: empty() };
  const acc: Record<Color, number[]> = { w: [], b: [] };
  for (const r of reviews) { counts[r.color][r.quality]++; acc[r.color].push(moveAccuracy(r.loss)); }
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);
  return { reviews, accuracy: { w: avg(acc.w), b: avg(acc.b) }, counts };
}

export { opp };

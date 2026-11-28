/**
 * Learning levels → how the computer chooses its moves.
 *
 * Decided by measurement (docs/engine-strength.md):
 *  - Stockfish's built-in handicap ("Skill Level", UCI_Elo ≥ 1320) cannot play weakly enough for
 *    young beginners: even Skill 0 blundered on ~1% of moves, and some of its errors are
 *    mechanical (aimless piece shuffles, endless checks) rather than human.
 *  - Levels 1–4 therefore use a "human-like" picker on top of a shallow Stockfish search:
 *      • shallow sight (depth 1–4): it misses forks/threats a beginner would also miss;
 *      • it chooses among the engine's candidate moves with level-dependent randomness;
 *      • with a small probability it plays a "careless" natural-looking move (capture, check,
 *        development, central pawn) without checking safety – the typical beginner error.
 *    Measured: these errors are mostly "left a piece hanging", like real beginners.
 *  - Levels 5–6 use Stockfish's own handicap / full strength, which suits stronger players.
 */
import type { Chess, Move } from 'chess.js';
import type { Engine } from './engine';
import { winPercent, type PvLine } from './uci';
import { PIECE_VALUE } from '../analysis/safety';

export type LevelId = 1 | 2 | 3 | 4 | 5 | 6;

interface HumanParams { depth: number; multipv: number; temp: number; careless: number }
type Behaviour =
  | { kind: 'human'; params: HumanParams }
  | { kind: 'builtin'; skill: number; movetime: number };

export interface Level { id: LevelId; name: string; description: string; behaviour: Behaviour }

export const LEVELS: Level[] = [
  { id: 1, name: 'מתחילים', description: 'כיתות א׳–ב׳', behaviour: { kind: 'human', params: { depth: 1, multipv: 6, temp: 8, careless: 0.35 } } },
  { id: 2, name: 'בסיסי', description: 'כיתות ג׳–ד׳', behaviour: { kind: 'human', params: { depth: 1, multipv: 6, temp: 6, careless: 0.25 } } },
  { id: 3, name: 'מתפתח', description: 'כיתות ה׳–ו׳', behaviour: { kind: 'human', params: { depth: 2, multipv: 5, temp: 4, careless: 0.12 } } },
  { id: 4, name: 'בינוני', description: 'חטיבת ביניים', behaviour: { kind: 'human', params: { depth: 4, multipv: 4, temp: 3, careless: 0.05 } } },
  { id: 5, name: 'מתקדם', description: 'תיכון ומבוגרים', behaviour: { kind: 'builtin', skill: 10, movetime: 400 } },
  { id: 6, name: 'מומחה', description: 'שחקנים מנוסים', behaviour: { kind: 'builtin', skill: 20, movetime: 1000 } },
];

export async function chooseEngineMove(engine: Engine, level: LevelId, startFen: string, moves: string[], pos: Chess, rnd: () => number = Math.random): Promise<string | null> {
  const b = LEVELS[level - 1].behaviour;
  if (b.kind === 'builtin') {
    const res = await engine.search({ startFen, moves, movetime: b.movetime, options: { 'Skill Level': b.skill } });
    return res.bestmove;
  }
  const res = await engine.search({ startFen, moves, depth: b.params.depth, multipv: b.params.multipv });
  if (!res.bestmove) return null;
  return humanPick(pos, res.lines, b.params, rnd) ?? res.bestmove;
}

// ---------------------------------------------------------------- human-like picker (pure)

const toUci = (m: Move) => m.from + m.to + (m.promotion ?? '');

/** How "natural" a move looks to a beginner who does not check whether it is safe. */
export function naturalness(chess: Chess, m: Move): number {
  let w = 1;
  if (m.captured) w += 2 + PIECE_VALUE[m.captured];                                 // grabbing material
  if (m.san.includes('+')) w += 2;                                                    // checks
  if ((m.piece === 'n' || m.piece === 'b') && /[18]/.test(m.from[1])) w += 2;         // development
  if (m.piece === 'p' && /[de]/.test(m.from[0]) && /[27]/.test(m.from[1])) w += 2;   // central pawns
  if (m.isKingsideCastle() || m.isQueensideCastle()) w += 2;
  else if (m.piece === 'k') w *= 0.15;                                                // aimless king walks
  if (m.piece === 'q' && chess.history().length < 10) w *= 0.6;                       // early queen trips
  const backwards = m.color === 'w' ? m.to[1] < m.from[1] : m.to[1] > m.from[1];
  if (backwards && !m.captured) w *= 0.4;                                             // beginners rarely retreat
  return w;
}

function weighted<T>(items: T[], weights: number[], rnd: () => number): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rnd() * total;
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

/** Beginners promote to a queen; under-promotion is treated as a queen promotion. */
function preferQueen(uci: string, legal: Set<string>): string {
  if (uci.length === 5 && uci[4] !== 'q' && legal.has(uci.slice(0, 4) + 'q')) return uci.slice(0, 4) + 'q';
  return uci;
}

/**
 * Picks a move like a player of limited strength would.
 * `lines` are Stockfish MultiPV lines for the side to move (best first).
 */
export function humanPick(chess: Chess, lines: PvLine[], p: HumanParams, rnd: () => number = Math.random): string | null {
  const legalMoves = chess.moves({ verbose: true });
  if (!legalMoves.length) return null;
  const legal = new Set(legalMoves.map(toUci));

  if (rnd() < p.careless) {
    const pool = legalMoves.filter(m => !m.promotion || m.promotion === 'q');
    return toUci(weighted(pool, pool.map(m => naturalness(chess, m)), rnd));
  }
  const candidates = lines.filter(l => l.pv[0] && legal.has(l.pv[0]));
  if (!candidates.length) return null;
  const best = winPercent(candidates[0].score);
  const weights = candidates.map(l => Math.exp(-(best - winPercent(l.score)) / p.temp));
  return preferQueen(weighted(candidates, weights, rnd).pv[0], legal);
}

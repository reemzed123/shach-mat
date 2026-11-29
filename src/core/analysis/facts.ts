/**
 * Verifiable position facts used by the tutor. Every function here answers a concrete,
 * checkable question (no heuristics dressed up as certainty):
 *  - how much material changes along a given line;
 *  - which captures a side could make that win material ("threats" in the null-move sense);
 *  - pawn-structure features; development; castling; forks.
 */
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { PIECE_VALUE, material, pieceSafety } from './safety';

export const opp = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function uciMove(chess: Chess, uci: string): Move | null {
  try { return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
}

/** Material balance change for `color` after playing up to `plies` moves of `line` from `fen`. */
export function materialSwing(fen: string, line: string[], color: Color, plies = 4): { swing: number; played: Move[] } {
  const c = new Chess(fen);
  const start = material(c).diff;
  const played: Move[] = [];
  for (const uci of line.slice(0, plies)) {
    const m = uciMove(c, uci);
    if (!m) break;
    played.push(m);
  }
  const sign = color === 'w' ? 1 : -1;
  return { swing: sign * (material(c).diff - start), played };
}

/** FEN with the other side to move (en passant cleared). Null when the side to move is in check. */
export function nullMoveFen(fen: string): string | null {
  const c = new Chess(fen);
  if (c.inCheck()) return null;
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  const swapped = parts.join(' ');
  try { new Chess(swapped); return swapped; } catch { return null; }
}

export interface CaptureThreat { from: Square; to: Square; piece: PieceSymbol; target: PieceSymbol; gain: number; san: string }

/**
 * Captures available to `color` in this position that win material by simple counting:
 * an undefended target, or a target worth more than the capturing piece.
 */
export function winningCaptures(fen: string, color: Color): CaptureThreat[] {
  let c: Chess;
  if (fen.split(' ')[1] === color) c = new Chess(fen);
  else { const n = nullMoveFen(fen); if (!n) return []; c = new Chess(n); }
  const out: CaptureThreat[] = [];
  for (const m of c.moves({ verbose: true })) {
    if (!m.captured || m.captured === 'k') continue;
    const defended = c.attackers(m.to, opp(color)).length > 0;
    const gain = defended ? PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] : PIECE_VALUE[m.captured];
    if (gain >= 2) out.push({ from: m.from, to: m.to, piece: m.piece, target: m.captured, gain, san: m.san });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

/** Mate-in-one moves available to `color` (if it were their move). */
export function mateInOne(fen: string, color: Color): string[] {
  let f = fen;
  if (fen.split(' ')[1] !== color) { const n = nullMoveFen(fen); if (!n) return []; f = n; }
  const c = new Chess(f);
  return c.moves().filter(san => { const x = new Chess(f); x.move(san); return x.isCheckmate(); });
}

/** Pieces of `victim` (king or value ≥ 3) attacked by the piece on `square`. */
export function forkTargets(chess: Chess, square: Square): Square[] {
  const attacker = chess.get(square);
  if (!attacker) return [];
  const victim = opp(attacker.color);
  const targets: Square[] = [];
  for (const row of chess.board()) for (const cell of row) {
    if (!cell || cell.color !== victim) continue;
    if (cell.type !== 'k' && PIECE_VALUE[cell.type] < 3) continue;
    if (chess.attackers(cell.square, attacker.color).includes(square)) targets.push(cell.square);
  }
  return targets;
}

// ---------------------------------------------------------------- pawn structure

export interface PawnStructure { doubled: string[]; isolated: Square[]; passed: Square[] }

export function pawnStructure(chess: Chess, color: Color): PawnStructure {
  const mine = chess.findPiece({ type: 'p', color });
  const theirs = chess.findPiece({ type: 'p', color: opp(color) });
  const files = (sqs: Square[]) => sqs.map(s => s.charCodeAt(0) - 97);
  const myFiles = files(mine);
  const doubled = [...new Set(myFiles.filter((f, i) => myFiles.indexOf(f) !== i))].map(f => String.fromCharCode(97 + f));
  const isolated = mine.filter(s => { const f = s.charCodeAt(0) - 97; return !myFiles.includes(f - 1) && !myFiles.includes(f + 1); });
  const passed = mine.filter(s => {
    const f = s.charCodeAt(0) - 97, r = +s[1];
    return !theirs.some(t => {
      const tf = t.charCodeAt(0) - 97, tr = +t[1];
      return Math.abs(tf - f) <= 1 && (color === 'w' ? tr > r : tr < r);
    });
  });
  return { doubled, isolated, passed };
}

// ---------------------------------------------------------------- development & king

const HOME_MINORS: Record<Color, Square[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

/** Minor pieces still on their starting squares. */
export function undevelopedMinors(chess: Chess, color: Color): Square[] {
  return HOME_MINORS[color].filter(sq => {
    const p = chess.get(sq);
    return p && p.color === color && (p.type === 'n' || p.type === 'b');
  });
}

export function hasCastled(history: Move[], color: Color): boolean {
  return history.some(m => m.color === color && (m.isKingsideCastle() || m.isQueensideCastle()));
}

export function canStillCastle(chess: Chess, color: Color): boolean {
  const r = chess.getCastlingRights(color);
  return !!(r.k || r.q);
}

/** Pieces of `color` that are attacked and insufficiently defended (see safety.ts). */
export function hangingSquares(fen: string, color: Color): Square[] {
  return pieceSafety(new Chess(fen), color).filter(p => p.hanging).map(p => p.square);
}

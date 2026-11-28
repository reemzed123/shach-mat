/**
 * Piece safety – factual, rule-based checks (no engine): which pieces are attacked,
 * defended, or "hanging". Used by hints, "explain the position" and later by the tutor.
 *
 * Limitations (stated so explanations never overclaim):
 *  - Counts direct attackers/defenders only (no x-rays, no exchange sequence evaluation).
 *  - A defender that is pinned still counts as a defender.
 */
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export const PIECE_VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export interface PieceSafety {
  square: Square;
  piece: PieceSymbol;
  color: Color;
  attackers: Square[];
  defenders: Square[];
  /** Cheapest attacker value (Infinity when not attacked). */
  cheapestAttacker: number;
  /** Attacked and either undefended, or attacked by a cheaper piece. */
  hanging: boolean;
  reason?: 'undefended' | 'cheaper-attacker';
}

const opp = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export function pieceSafety(chess: Chess, color: Color): PieceSafety[] {
  const out: PieceSafety[] = [];
  for (const row of chess.board()) for (const cell of row) {
    if (!cell || cell.color !== color || cell.type === 'k') continue;
    const attackers = chess.attackers(cell.square, opp(color));
    if (!attackers.length) continue;
    const defenders = chess.attackers(cell.square, color);
    const cheapestAttacker = Math.min(...attackers.map(s => PIECE_VALUE[chess.get(s)!.type] || 100));
    let reason: PieceSafety['reason'];
    if (!defenders.length) reason = 'undefended';
    else if (cheapestAttacker < PIECE_VALUE[cell.type]) reason = 'cheaper-attacker';
    out.push({ square: cell.square, piece: cell.type, color, attackers, defenders, cheapestAttacker, hanging: !!reason, reason });
  }
  return out.sort((a, b) => PIECE_VALUE[b.piece] - PIECE_VALUE[a.piece]);
}

export const hangingPieces = (chess: Chess, color: Color) => pieceSafety(chess, color).filter(p => p.hanging);

/** Material count per side and the difference from White's point of view. */
export function material(chess: Chess) {
  const m = { w: 0, b: 0 };
  for (const row of chess.board()) for (const c of row) if (c) m[c.color] += PIECE_VALUE[c.type];
  return { ...m, diff: m.w - m.b };
}

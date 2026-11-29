/**
 * Move classification for the tutor.
 *
 * Input: the position before the move, the move, and two engine searches (before the move,
 * from the mover's side; after the move, from the opponent's side). Output: a quality grade
 * and a list of findings – each one a fact that was verified on the board or along the
 * engine's principal variation. The explanation layer (explain.ts) only verbalises findings;
 * it never adds reasons that are not here.
 *
 * Kinds of findings (the distinctions the product requires):
 *   tactical mistake      → allows-mate, hanging, allows-fork, loses-material
 *   missed opportunity    → missed-mate, missed-material
 *   gave up an advantage  → gave-up-advantage
 *   strategic mistake     → positional (with concrete facts, or 'unclear' when none is certain)
 *   good / preparing move → wins-material, mate, creates-threat, saves-piece, develops, castles, center
 */
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { negate, scoreToCp, winPercent, type PvLine, type Score } from '../engine/uci';
import { PIECE_VALUE } from '../analysis/safety';
import {
  canStillCastle, forkTargets, hangingSquares, materialSwing, mateInOne, opp, pawnStructure,
  uciMove, undevelopedMinors, winningCaptures,
} from '../analysis/facts';

export type Quality = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export type Finding =
  // tactical mistakes
  | { kind: 'allows-mate'; mateIn: number; line: string[] }
  | { kind: 'hanging'; piece: PieceSymbol; square: Square; cause: 'moved-piece' | 'removed-defender' | 'ignored-threat' | 'left-undefended'; capture: string; defenderFrom?: Square }
  | { kind: 'allows-fork'; forker: PieceSymbol; square: Square; targets: Square[]; reply: string }
  | { kind: 'allows-discovered'; reply: string; revealer: Square; target: Square; targetPiece: PieceSymbol }
  | { kind: 'loses-material'; amount: number; line: string[] }
  // missed opportunities
  | { kind: 'missed-mate'; mateIn: number; move: string }
  | { kind: 'missed-material'; amount: number; move: string; target?: PieceSymbol; targetSquare?: Square }
  // advantage
  | { kind: 'gave-up-advantage'; fromWp: number; toWp: number }
  // strategic
  | { kind: 'positional'; facts: PositionalFact[] }
  // good / preparing moves
  | { kind: 'mate' }
  | { kind: 'check' }
  | { kind: 'wins-material'; amount: number; piece?: PieceSymbol }
  | { kind: 'creates-threat'; threat: string; target: PieceSymbol; targetSquare: Square; mate?: boolean }
  | { kind: 'saves-piece'; piece: PieceSymbol; from: Square }
  | { kind: 'develops'; piece: PieceSymbol }
  | { kind: 'castles' }
  | { kind: 'center' };

export type PositionalFact =
  | { fact: 'doubled-pawns'; file: string }
  | { fact: 'isolated-pawn'; square: Square }
  | { fact: 'lost-castling' }
  | { fact: 'king-shelter'; square: Square }
  | { fact: 'rim-knight'; square: Square }
  | { fact: 'early-queen' }
  | { fact: 'same-piece-twice'; undeveloped: number }
  | { fact: 'unclear' };

export interface MoveReview {
  san: string;
  uci: string;
  color: Color;
  quality: Quality;
  /** Win-percentage lost by the move (0..100), from the mover's point of view. */
  loss: number;
  wpBefore: number;
  wpAfter: number;
  findings: Finding[];
  best?: { uci: string; san: string; line: string[] };
  /** The opponent's best reply and continuation, in SAN. */
  reply?: { uci: string; san: string; line: string[] };
}

export interface ClassifyInput {
  fenBefore: string;
  move: Move;              // as played (chess.js verbose move)
  before: PvLine[];        // engine lines for the position before the move (mover to move)
  after: PvLine[];         // engine lines for the position after the move (opponent to move)
  /** Moves of this game played so far by the mover (for opening facts), optional. */
  moverHistory?: Move[];
}

export function qualityOf(loss: number, isBest: boolean): Quality {
  if (isBest || loss < 1) return isBest ? 'best' : 'excellent';
  if (loss < 4) return 'excellent';
  if (loss < 10) return 'good';
  if (loss < 20) return 'inaccuracy';
  if (loss < 30) return 'mistake';
  return 'blunder';
}

const toSanLine = (fen: string, uci: string[], max = 6): string[] => {
  const c = new Chess(fen);
  const out: string[] = [];
  for (const u of uci.slice(0, max)) { const m = uciMove(c, u); if (!m) break; out.push(m.san); }
  return out;
};

const mateOf = (s: Score | undefined) => (s && s.mate !== undefined ? s.mate : undefined);

export function classifyMove(input: ClassifyInput): MoveReview {
  const { fenBefore, move } = input;
  const mover = move.color;
  const them = opp(mover);
  const uci = move.from + move.to + (move.promotion ?? '');
  const after = new Chess(fenBefore); after.move({ from: move.from, to: move.to, promotion: move.promotion });
  const fenAfter = after.fen();

  const bestLine = input.before[0];
  const replyLine = input.after[0];
  // scores from the mover's point of view
  const sBefore: Score | undefined = bestLine?.score;
  let sAfter: Score | undefined = replyLine ? negate(replyLine.score) : undefined;
  if (after.isCheckmate()) sAfter = { mate: 1 };
  else if (after.isDraw() || after.isStalemate()) sAfter = { cp: 0 };

  const wpBefore = sBefore ? winPercent(sBefore) : 50;
  const wpAfter = sAfter ? winPercent(sAfter) : wpBefore;
  const isBest = !!bestLine && bestLine.pv[0] === uci;
  const loss = Math.max(0, wpBefore - wpAfter);
  const quality = qualityOf(loss, isBest);

  const findings: Finding[] = [];
  const review: MoveReview = { san: move.san, uci, color: mover, quality, loss, wpBefore, wpAfter, findings };
  if (bestLine?.pv.length) review.best = { uci: bestLine.pv[0], san: toSanLine(fenBefore, bestLine.pv, 1)[0], line: toSanLine(fenBefore, bestLine.pv) };
  if (replyLine?.pv.length) review.reply = { uci: replyLine.pv[0], san: toSanLine(fenAfter, replyLine.pv, 1)[0], line: toSanLine(fenAfter, replyLine.pv) };

  // ---------------- good-move facts (always collected; shown mainly for good moves)
  if (after.isCheckmate()) findings.push({ kind: 'mate' });
  else if (after.inCheck()) findings.push({ kind: 'check' });

  const ourLine = replyLine ? [uci, ...replyLine.pv] : [uci];
  const ourSwing = materialSwing(fenBefore, ourLine, mover, 5).swing;
  if (move.captured && ourSwing >= 2) findings.push({ kind: 'wins-material', amount: ourSwing, piece: move.captured });

  const hangingBefore = hangingSquares(fenBefore, mover);
  if (hangingBefore.includes(move.from) && !hangingSquares(fenAfter, mover).includes(move.to) && loss < 10) {
    findings.push({ kind: 'saves-piece', piece: move.piece, from: move.from });
  }

  if (!after.isCheckmate() && loss < 10) {
    // a new threat: after the move, if it were our turn again, we could win material or mate
    const threatsBefore = new Set(winningCaptures(fenBefore, mover).map(t => t.to));
    const newThreat = winningCaptures(fenAfter, mover).find(t => !threatsBefore.has(t.to));
    const mateThreat = mateInOne(fenAfter, mover)[0];
    if (mateThreat && !mateInOne(fenBefore, mover).length) {
      const t = new Chess(fenAfter);
      findings.push({ kind: 'creates-threat', threat: mateThreat, target: 'k', targetSquare: t.findPiece({ type: 'k', color: them })[0], mate: true });
    } else if (newThreat) {
      findings.push({ kind: 'creates-threat', threat: newThreat.san, target: newThreat.target, targetSquare: newThreat.to });
    }
  }

  const fullmove = Number(fenBefore.split(' ')[5]) || 1;
  if (move.isKingsideCastle() || move.isQueensideCastle()) findings.push({ kind: 'castles' });
  else if ((move.piece === 'n' || move.piece === 'b') && /[18]/.test(move.from[1]) && fullmove <= 15) findings.push({ kind: 'develops', piece: move.piece });
  else if (move.piece === 'p' && /^[de][45]$/.test(move.to) && fullmove <= 10) findings.push({ kind: 'center' });

  if (loss < 10) return review;

  // ---------------- mistakes: find the verifiable reason, most concrete first
  const mistakes: Finding[] = [];
  const mateAgainst = mateOf(sAfter);
  if (mateAgainst !== undefined && mateAgainst < 0 && replyLine) {
    mistakes.push({ kind: 'allows-mate', mateIn: -mateAgainst, line: toSanLine(fenAfter, replyLine.pv, 2 * -mateAgainst) });
  }

  const mateFor = mateOf(sBefore);
  if (mateFor !== undefined && mateFor > 0 && !(mateOf(sAfter) !== undefined && mateOf(sAfter)! > 0) && review.best) {
    mistakes.push({ kind: 'missed-mate', mateIn: mateFor, move: review.best.san });
  }

  if (!mistakes.length && replyLine?.pv.length) {
    const { swing } = materialSwing(fenAfter, replyLine.pv, mover, 4);
    const reply = new Chess(fenAfter);
    const r = uciMove(reply, replyLine.pv[0]);
    if (r && swing <= -2) {
      const before = new Chess(fenBefore);
      if (r.captured && PIECE_VALUE[r.captured] >= 1) {
        const target = r.to;
        let cause: Extract<Finding, { kind: 'hanging' }>['cause'] = 'left-undefended';
        let defenderFrom: Square | undefined;
        if (target === move.to) cause = 'moved-piece';
        else if (before.attackers(target, mover).includes(move.from) && !after.attackers(target, mover).length) { cause = 'removed-defender'; defenderFrom = move.from; }
        else if (before.attackers(target, them).length) cause = 'ignored-threat';
        mistakes.push({ kind: 'hanging', piece: r.captured, square: target, cause, capture: r.san, defenderFrom });
      } else {
        const targets = forkTargets(reply, r.to);
        const disc = discoveredTarget(after, reply, r.from, r.to, mover);
        if (targets.length >= 2) mistakes.push({ kind: 'allows-fork', forker: r.piece, square: r.to, targets, reply: r.san });
        else if (disc) mistakes.push({ kind: 'allows-discovered', reply: r.san, revealer: disc.revealer, target: disc.target, targetPiece: disc.piece });
        else mistakes.push({ kind: 'loses-material', amount: -swing, line: toSanLine(fenAfter, replyLine.pv, 4) });
      }
    }
  }

  if (!mistakes.some(f => f.kind === 'missed-mate') && bestLine?.pv.length && review.best) {
    const bestSwing = materialSwing(fenBefore, bestLine.pv, mover, 5).swing;
    if (bestSwing >= 2 && bestSwing - ourSwing >= 2) {
      const bm = new Chess(fenBefore).move({ from: bestLine.pv[0].slice(0, 2), to: bestLine.pv[0].slice(2, 4), promotion: bestLine.pv[0][4] });
      mistakes.push({ kind: 'missed-material', amount: bestSwing, move: review.best.san, target: bm.captured, targetSquare: bm.captured ? bm.to : undefined });
    }
  }

  if (wpBefore >= 70 && wpAfter <= 60) mistakes.push({ kind: 'gave-up-advantage', fromWp: wpBefore, toWp: wpAfter });

  const tactical = mistakes.some(f => ['allows-mate', 'hanging', 'allows-fork', 'allows-discovered', 'loses-material', 'missed-mate', 'missed-material'].includes(f.kind));
  if (!tactical) mistakes.push({ kind: 'positional', facts: positionalFacts(fenBefore, fenAfter, move, input.moverHistory ?? []) });

  // mistakes first, then whatever good facts remain relevant (e.g. "it was a check, but…")
  review.findings = [...mistakes, ...findings.filter(f => f.kind === 'check' || f.kind === 'wins-material')];
  return review;
}

/**
 * Discovered attack: after the opponent's move from `from` to `to`, a DIFFERENT opponent piece now
 * attacks a valuable piece of `victim` (or its king) that it did not attack before the move.
 */
export function discoveredTarget(before: Chess, after: Chess, from: Square, to: Square, victim: Color): { revealer: Square; target: Square; piece: PieceSymbol } | null {
  const attackerColor = opp(victim);
  for (const row of after.board()) for (const cell of row) {
    if (!cell || cell.color !== victim || (cell.type !== 'k' && PIECE_VALUE[cell.type] < 3)) continue;
    const now = after.attackers(cell.square, attackerColor).filter(s => s !== to);
    const was = before.attackers(cell.square, attackerColor);
    const revealer = now.find(s => !was.includes(s) && s !== from);
    if (revealer) return { revealer, target: cell.square, piece: cell.type };
  }
  return null;
}

/** Concrete positional changes caused by the move. Returns [{fact:'unclear'}] when none is found. */
export function positionalFacts(fenBefore: string, fenAfter: string, move: Move, moverHistory: Move[]): PositionalFact[] {
  const before = new Chess(fenBefore), after = new Chess(fenAfter);
  const me = move.color;
  const facts: PositionalFact[] = [];
  const psB = pawnStructure(before, me), psA = pawnStructure(after, me);
  for (const f of psA.doubled) if (!psB.doubled.includes(f)) facts.push({ fact: 'doubled-pawns', file: f });
  for (const s of psA.isolated) if (!psB.isolated.includes(s) && !(move.piece === 'p' && s === move.to && psB.isolated.includes(move.from))) facts.push({ fact: 'isolated-pawn', square: s });
  if (canStillCastle(before, me) && !canStillCastle(after, me) && !(move.isKingsideCastle() || move.isQueensideCastle())) facts.push({ fact: 'lost-castling' });
  // pawn moved in front of an already castled king
  const king = after.findPiece({ type: 'k', color: me })[0];
  if (move.piece === 'p' && king && /^[gh]|^[abc]/.test(king) && ((me === 'w' && king[1] === '1') || (me === 'b' && king[1] === '8'))) {
    const kf = king.charCodeAt(0), mf = move.from.charCodeAt(0);
    if (Math.abs(kf - mf) <= 1) facts.push({ fact: 'king-shelter', square: move.from });
  }
  if (move.piece === 'n' && /^[ah]/.test(move.to) && !/^[ah]/.test(move.from)) facts.push({ fact: 'rim-knight', square: move.to });
  const fullmove = Number(fenBefore.split(' ')[5]) || 1;
  if (fullmove <= 8 && move.piece === 'q' && undevelopedMinors(before, me).length >= 3) facts.push({ fact: 'early-queen' });
  if (fullmove <= 10 && move.piece !== 'p' && moverHistory.some(m => m.to === move.from && m.piece === move.piece) && !move.captured) {
    const und = undevelopedMinors(before, me).length;
    if (und >= 2) facts.push({ fact: 'same-piece-twice', undeveloped: und });
  }
  return facts.length ? facts : [{ fact: 'unclear' }];
}

/** Win% swing threshold helpers for UI. */
export const isMistake = (q: Quality) => q === 'mistake' || q === 'blunder';
export const scoreCp = (s: Score) => scoreToCp(s);

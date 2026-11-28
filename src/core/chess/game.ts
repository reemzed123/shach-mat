/**
 * GameSession – the single source of truth for a game (or a lesson position).
 *
 * Design notes:
 *  - We never rely on a bare FEN for a live game. A session stores the start
 *    FEN, optional "setup" moves that led to it (so threefold repetition is
 *    detected correctly even in prepared scenarios), and the full move list.
 *  - A cursor allows stepping back/forward without losing the moves.
 *    Playing a new move while the cursor is in the past truncates the future
 *    (simple, predictable behaviour for learners). Variation trees are a
 *    separate concern handled by the openings module.
 *  - All rule logic is delegated to chess.js; this class only orchestrates.
 */
import { Chess, DEFAULT_POSITION, validateFen, type Move, type Square, type PieceSymbol } from 'chess.js';

export type Color = 'w' | 'b';

export type GameResult =
  | { kind: 'ongoing' }
  | { kind: 'checkmate'; winner: Color }
  | { kind: 'stalemate' }
  | { kind: 'draw'; reason: 'threefold' | 'fifty-moves' | 'insufficient-material' };

export interface MoveInput {
  from: string;
  to: string;
  promotion?: PieceSymbol;
}

export interface SessionInit {
  /** Position where the session's own move list starts. Defaults to the standard start. */
  fen?: string;
  /**
   * Moves (SAN or LAN) played *before* `fen` was reached, starting from `setupFen`.
   * Used only to rebuild repetition history; they are not shown or navigable.
   */
  setupFen?: string;
  setupMoves?: string[];
}

export class InvalidPositionError extends Error {}

export class GameSession {
  private readonly baseFen: string;
  private readonly setupFen: string | undefined;
  private readonly setupMoves: string[];
  private moves: Move[] = [];
  private cursor = 0; // number of moves currently applied (0..moves.length)
  private chess: Chess;

  constructor(init: SessionInit = {}) {
    this.setupFen = init.setupFen;
    this.setupMoves = init.setupMoves ?? [];
    if (this.setupMoves.length > 0) {
      const c = this.freshSetup();
      this.baseFen = c.fen();
      if (init.fen && normalizeFen(new Chess(init.fen).fen()) !== normalizeFen(this.baseFen)) {
        throw new InvalidPositionError('setupMoves do not lead to the given fen');
      }
    } else {
      const fen = init.fen ?? DEFAULT_POSITION;
      const v = validateFen(fen);
      if (!v.ok) throw new InvalidPositionError(v.error ?? 'invalid FEN');
      this.baseFen = fen;
    }
    this.chess = this.rebuild(0);
  }

  static fromPgn(pgn: string): GameSession {
    const c = new Chess();
    c.loadPgn(pgn); // throws on invalid PGN
    const headers = c.getHeaders();
    const start = headers['FEN'] && headers['SetUp'] === '1' ? headers['FEN'] : undefined;
    const session = new GameSession({ fen: start });
    for (const m of c.history({ verbose: true })) session.play({ from: m.from, to: m.to, promotion: m.promotion });
    return session;
  }

  // ---------- queries ----------
  get fen(): string { return this.chess.fen(); }
  get startFen(): string { return this.baseFen; }
  get turn(): Color { return this.chess.turn(); }
  get ply(): number { return this.cursor; }
  get length(): number { return this.moves.length; }
  get history(): readonly Move[] { return this.moves; }
  get lastMove(): Move | undefined { return this.moves[this.cursor - 1]; }
  get atEnd(): boolean { return this.cursor === this.moves.length; }
  get inCheck(): boolean { return this.chess.inCheck(); }

  /** Legal destinations per origin square, in the shape the board expects. */
  legalDests(): Map<Square, Square[]> {
    const dests = new Map<Square, Square[]>();
    for (const m of this.chess.moves({ verbose: true })) {
      const list = dests.get(m.from);
      if (list) { if (!list.includes(m.to)) list.push(m.to); } else dests.set(m.from, [m.to]);
    }
    return dests;
  }

  legalMoves(): Move[] { return this.chess.moves({ verbose: true }); }

  isPromotion(from: string, to: string): boolean {
    return this.chess.moves({ verbose: true }).some(m => m.from === from && m.to === to && m.promotion);
  }

  result(): GameResult {
    const c = this.chess;
    if (c.isCheckmate()) return { kind: 'checkmate', winner: c.turn() === 'w' ? 'b' : 'w' };
    if (c.isStalemate()) return { kind: 'stalemate' };
    if (c.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient-material' };
    if (c.isThreefoldRepetition()) return { kind: 'draw', reason: 'threefold' };
    if (c.isDrawByFiftyMoves()) return { kind: 'draw', reason: 'fifty-moves' };
    return { kind: 'ongoing' };
  }

  /** Read-only access to the underlying position for analysis modules. */
  position(): Chess { return new Chess(this.chess.fen()); }

  // ---------- mutations ----------
  /** Plays a move at the cursor. Returns the move, or null if illegal. */
  play(input: MoveInput | string): Move | null {
    if (this.result().kind !== 'ongoing') return null;
    let move: Move;
    try {
      move = this.chess.move(input);
    } catch {
      return null;
    }
    this.moves.length = this.cursor; // drop the "future" if we were in the past
    this.moves.push(move);
    this.cursor++;
    return move;
  }

  back(): boolean { return this.goTo(this.cursor - 1); }
  forward(): boolean { return this.goTo(this.cursor + 1); }
  toStart(): boolean { return this.goTo(0); }
  toEnd(): boolean { return this.goTo(this.moves.length); }

  goTo(ply: number): boolean {
    if (ply < 0 || ply > this.moves.length || ply === this.cursor) return false;
    if (ply === this.cursor - 1) this.chess.undo();
    else if (ply === this.cursor + 1) this.chess.move(this.moves[this.cursor].san);
    else this.chess = this.rebuild(ply);
    this.cursor = ply;
    return true;
  }

  /** Removes the last `n` moves permanently (take-back in a game). */
  takeBack(n = 1): void {
    const target = Math.max(0, this.moves.length - n);
    this.moves.length = target;
    this.chess = this.rebuild(target);
    this.cursor = target;
  }

  reset(): void {
    this.moves = [];
    this.chess = this.rebuild(0);
    this.cursor = 0;
  }

  pgn(headers: Record<string, string> = {}): string {
    const c = this.baseFen === DEFAULT_POSITION ? new Chess() : new Chess(this.baseFen);
    if (this.baseFen !== DEFAULT_POSITION) { c.setHeader('SetUp', '1'); c.setHeader('FEN', this.baseFen); }
    for (const [k, v] of Object.entries(headers)) c.setHeader(k, v);
    for (const m of this.moves) c.move(m.san);
    return c.pgn();
  }

  // ---------- internals ----------
  private freshSetup(): Chess {
    const c = new Chess(this.setupFen ?? DEFAULT_POSITION);
    for (const m of this.setupMoves) c.move(m);
    return c;
  }

  /** Builds a Chess instance with full repetition history, at `ply`. */
  private rebuild(ply: number): Chess {
    const c = this.setupMoves.length > 0 ? this.freshSetup() : new Chess(this.baseFen);
    for (let i = 0; i < ply; i++) c.move(this.moves[i].san);
    return c;
  }
}

/** FEN without move counters – useful to compare positions. */
export function normalizeFen(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

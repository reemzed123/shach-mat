import { describe, expect, it } from 'vitest';
import { GameSession, InvalidPositionError } from '../src/core/chess/game';
import { moveRows, tokenizeSan } from '../src/core/chess/notation';

const play = (g: GameSession, ...moves: string[]) => moves.forEach(m => expect(g.play(m), m).not.toBeNull());

describe('basic legality', () => {
  it('starts with 20 legal moves and rejects illegal ones', () => {
    const g = new GameSession();
    expect(g.legalMoves()).toHaveLength(20);
    expect(g.play({ from: 'e2', to: 'e5' })).toBeNull();
    expect(g.play({ from: 'e7', to: 'e5' })).toBeNull(); // not black's turn
    expect(g.play({ from: 'g1', to: 'f3' })?.san).toBe('Nf3');
  });

  it('cannot leave own king in check (pinned piece)', () => {
    const g = new GameSession({ fen: '4k3/4r3/8/8/8/8/4B3/4K3 w - - 0 1' });
    expect(g.legalDests().get('e2')).toBeUndefined();
  });

  it('rejects an invalid FEN', () => {
    expect(() => new GameSession({ fen: 'not a fen' })).toThrow(InvalidPositionError);
    expect(() => new GameSession({ fen: '8/8/8/8/8/8/8/8 w - - 0 1' })).toThrow(InvalidPositionError);
  });
});

describe('castling', () => {
  const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
  it('allows short and long castling and moves the rook', () => {
    const g = new GameSession({ fen });
    expect(g.play({ from: 'e1', to: 'g1' })?.san).toBe('O-O');
    expect(g.play({ from: 'e8', to: 'c8' })?.san).toBe('O-O-O');
    const p = g.position();
    expect(p.get('f1')).toEqual({ type: 'r', color: 'w' });
    expect(p.get('d8')).toEqual({ type: 'r', color: 'b' });
  });
  it('forbids castling out of, through, or into check', () => {
    // black rook on e8 gives check
    expect(new GameSession({ fen: '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1' }).legalDests().get('e1')).not.toContain('g1');
    // f1 attacked by black bishop on c4
    const through = new GameSession({ fen: '6k1/8/8/8/2b5/8/8/R3K2R w KQ - 0 1' });
    expect(through.legalDests().get('e1')).not.toContain('g1');
    expect(through.legalDests().get('e1')).toContain('c1');
    // g1 attacked by rook on g8
    expect(new GameSession({ fen: '1k4r1/8/8/8/8/8/8/R3K2R w KQ - 0 1' }).legalDests().get('e1')).not.toContain('g1');
  });
  it('loses the right after king or rook moved', () => {
    const g = new GameSession({ fen: 'r3k2r/p7/8/8/8/8/8/R3K2R w KQkq - 0 1' });
    play(g, 'Rh2', 'a6', 'Rh1', 'a5');
    expect(g.legalDests().get('e1')).not.toContain('g1');
    expect(g.legalDests().get('e1')).toContain('c1');
  });
  it('forbids long castling when b1 is occupied', () => {
    const g = new GameSession({ fen: 'r3k2r/8/8/8/8/8/8/RN2K2R w KQkq - 0 1' });
    expect(g.legalDests().get('e1')).not.toContain('c1');
  });
});

describe('en passant', () => {
  it('is available only immediately after the double step', () => {
    const g = new GameSession();
    play(g, 'e4', 'a6', 'e5', 'd5');
    const ep = g.play({ from: 'e5', to: 'd6' });
    expect(ep?.isEnPassant()).toBe(true);
    expect(g.position().get('d5')).toBeUndefined();
  });
  it('expires after one move', () => {
    const g = new GameSession();
    play(g, 'e4', 'a6', 'e5', 'd5', 'h3', 'h6');
    expect(g.play({ from: 'e5', to: 'd6' })).toBeNull();
  });
  it('is illegal when it would expose the king', () => {
    // White king a5, white pawn b5, black pawn c5 just moved, black rook h5: capturing opens the rank
    const g = new GameSession({ fen: '8/8/8/KPp4r/8/8/8/7k w - c6 0 1' });
    expect(g.play({ from: 'b5', to: 'c6' })).toBeNull();
  });
});

describe('promotion', () => {
  it('requires choosing a piece and supports under-promotion', () => {
    const g = new GameSession({ fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1' });
    expect(g.isPromotion('a7', 'a8')).toBe(true);
    expect(g.play({ from: 'a7', to: 'a8', promotion: 'n' })?.san).toBe('a8=N');
    expect(g.position().get('a8')).toEqual({ type: 'n', color: 'w' });
  });
  it('can promote with capture', () => {
    const g = new GameSession({ fen: '1r5k/P7/8/8/8/8/8/K7 w - - 0 1' });
    expect(g.play({ from: 'a7', to: 'b8', promotion: 'q' })?.san).toBe('axb8=Q+');
  });
});

describe('game end', () => {
  it("detects fool's mate", () => {
    const g = new GameSession();
    play(g, 'f3', 'e5', 'g4', 'Qh4#');
    expect(g.result()).toEqual({ kind: 'checkmate', winner: 'b' });
    expect(g.play('a3')).toBeNull();
  });
  it('detects stalemate', () => {
    const g = new GameSession({ fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1' });
    expect(g.result()).toEqual({ kind: 'stalemate' });
  });
  it('detects insufficient material (K+B vs K)', () => {
    const g = new GameSession({ fen: '8/8/8/4k3/8/8/2B5/4K3 w - - 0 1' });
    expect(g.result()).toEqual({ kind: 'draw', reason: 'insufficient-material' });
  });
  it('detects the fifty-move rule', () => {
    const g = new GameSession({ fen: '8/8/8/4k3/8/8/2R5/4K3 w - - 99 80' });
    play(g, 'Rc3');
    expect(g.result()).toEqual({ kind: 'draw', reason: 'fifty-moves' });
  });
  it('detects threefold repetition from full history', () => {
    const g = new GameSession();
    play(g, 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1');
    expect(g.result().kind).toBe('ongoing');
    play(g, 'Ng8');
    expect(g.result()).toEqual({ kind: 'draw', reason: 'threefold' });
  });
  it('counts repetitions that happened before a prepared position (setup moves)', () => {
    const g = new GameSession({ setupMoves: ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1'] });
    expect(g.startFen.startsWith('rnbqkb1r/pppppppp/5n2')).toBe(true);
    play(g, 'Ng8');
    expect(g.result()).toEqual({ kind: 'draw', reason: 'threefold' });
  });
  it('rejects setup moves that do not match the given FEN', () => {
    expect(() => new GameSession({ setupMoves: ['e4'], fen: '8/8/8/4k3/8/8/2R5/4K3 w - - 0 1' })).toThrow();
  });
});

describe('navigation', () => {
  it('steps back and forward without losing moves', () => {
    const g = new GameSession();
    play(g, 'e4', 'e5', 'Nf3', 'Nc6');
    const end = g.fen;
    g.back(); g.back();
    expect(g.ply).toBe(2);
    expect(g.turn).toBe('w');
    g.forward(); g.forward();
    expect(g.fen).toBe(end);
    g.toStart();
    expect(g.ply).toBe(0);
    expect(g.forward()).toBe(true);
    g.goTo(4);
    expect(g.fen).toBe(end);
    expect(g.forward()).toBe(false);
  });
  it('keeps repetition counts correct after jumping around', () => {
    const g = new GameSession();
    play(g, 'Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8');
    g.toStart(); g.toEnd();
    expect(g.result()).toEqual({ kind: 'draw', reason: 'threefold' });
    g.back();
    expect(g.result().kind).toBe('ongoing');
  });
  it('truncates the future when playing from the past', () => {
    const g = new GameSession();
    play(g, 'e4', 'e5', 'Nf3');
    g.goTo(1);
    play(g, 'c5');
    expect(g.length).toBe(2);
    expect(g.history.map(m => m.san)).toEqual(['e4', 'c5']);
  });
  it('take-back and reset', () => {
    const g = new GameSession();
    play(g, 'e4', 'e5', 'Nf3');
    g.takeBack(2);
    expect(g.history.map(m => m.san)).toEqual(['e4']);
    g.reset();
    expect(g.length).toBe(0);
  });
});

describe('PGN', () => {
  it('round-trips, including a custom start position', () => {
    const g = new GameSession({ fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1' });
    play(g, 'O-O', 'O-O-O');
    const again = GameSession.fromPgn(g.pgn());
    expect(again.fen).toBe(g.fen);
    expect(again.startFen).toBe(g.startFen);
  });
});

describe('notation', () => {
  it('tokenizes SAN for figurine display', () => {
    expect(tokenizeSan('Nxe5+')).toEqual([{ piece: 'n', text: '' }, { text: 'xe5+' }]);
    expect(tokenizeSan('exd8=Q#')).toEqual([{ text: 'exd8=' }, { piece: 'q', text: '#' }]);
    expect(tokenizeSan('O-O')).toEqual([{ text: 'O-O' }]);
  });
  it('builds move rows when black moves first', () => {
    const rows = moveRows(['a', 'b', 'c'], 'b', 10);
    expect(rows).toEqual([
      { no: 10, black: { m: 'a', ply: 1 } },
      { no: 11, white: { m: 'b', ply: 2 }, black: { m: 'c', ply: 3 } },
    ]);
  });
});

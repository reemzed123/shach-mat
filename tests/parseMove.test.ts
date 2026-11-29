import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { parseTypedMove } from '../src/core/chess/parseMove';

const san = (fen: string | undefined, s: string) => { const r = parseTypedMove(new Chess(fen), s); return r.ok ? r.move.san : r.reason; };

describe('typed moves', () => {
  it('accepts Hebrew and Latin from-to, destination-only and SAN', () => {
    expect(san(undefined, 'ה2ה4')).toBe('e4');
    expect(san(undefined, 'e2e4')).toBe('e4');
    expect(san(undefined, 'ה4')).toBe('e4');
    expect(san(undefined, 'Nf3')).toBe('Nf3');
    expect(san(undefined, 'ז1ו3')).toBe('Nf3');
    expect(san(undefined, 'ז1-ו3')).toBe('Nf3');
  });
  it('reports ambiguity and illegal moves', () => {
    expect(san(undefined, 'ו3')).toBe('f3'); // SAN: a bare square is a pawn move
    const open = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(san(open, 'ה2')).toBe('ambiguous'); // Qe2, Be2, Ke2, Ne2
    expect(san(undefined, 'ה5')).toBe('illegal');
    expect(san(undefined, '  ')).toBe('empty');
  });
  it('handles castling and promotion', () => {
    const fen = '4k2r/P7/8/8/8/8/8/R3K2R w KQk - 0 1';
    expect(san(fen, '0-0')).toBe('O-O');
    expect(san(fen, 'O-O-O')).toBe('O-O-O');
    expect(san(fen, 'א7א8')).toBe('a8=Q+'); // the new queen checks along the 8th rank
    expect(san(fen, 'a8=N')).toBe('a8=N');
    expect(san(fen, 'a8N')).toBe('a8=N');
  });
});

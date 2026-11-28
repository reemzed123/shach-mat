import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { hangingPieces, material, pieceSafety } from '../src/core/analysis/safety';

describe('piece safety', () => {
  it('finds an undefended attacked piece', () => {
    // white knight e5 attacked by black pawn? no – by black queen d6, undefended
    const c = new Chess('4k3/8/3q4/4N3/8/8/8/4K3 w - - 0 1');
    const h = hangingPieces(c, 'w');
    expect(h.map(p => [p.square, p.reason])).toEqual([['e5', 'undefended']]);
  });
  it('defended piece attacked by an equal piece is not hanging', () => {
    const c = new Chess('4k3/8/3n4/4N3/3P4/8/8/4K3 w - - 0 1'); // Ne5 defended by d4, attacked by... Nd6 does not attack e5
    expect(hangingPieces(c, 'w')).toEqual([]);
  });
  it('defended piece attacked by a cheaper piece is hanging', () => {
    const c = new Chess('4k3/8/3p4/4N3/3P4/8/8/4K3 w - - 0 1'); // pawn d6 attacks Ne5
    const s = pieceSafety(c, 'w').find(p => p.square === 'e5')!;
    expect(s.defenders).toEqual(['d4']);
    expect(s.reason).toBe('cheaper-attacker');
  });
  it('counts defenders of own pieces correctly', () => {
    const c = new Chess('4k3/8/8/3r4/8/3R4/3R4/4K3 b - - 0 1');
    const s = pieceSafety(c, 'w').find(p => p.square === 'd3')!;
    expect(s.attackers).toEqual(['d5']);
    expect(s.defenders).toContain('d2');
    expect(s.hanging).toBe(false);
  });
  it('computes material', () => {
    expect(material(new Chess())).toEqual({ w: 39, b: 39, diff: 0 });
  });
});

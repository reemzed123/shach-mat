import { describe, expect, it } from 'vitest';
import { LAB_POSITIONS } from '../src/content/labPositions';
import { GameSession } from '../src/core/chess/game';

describe('lab positions', () => {
  it.each(LAB_POSITIONS.map(p => [p.id, p] as const))('%s is a legal, ongoing position', (_id, p) => {
    const g = new GameSession({ fen: p.fen });
    expect(g.result().kind).toBe('ongoing');
  });
  it('hints describe real outcomes', () => {
    const at = (id: string) => new GameSession({ fen: LAB_POSITIONS.find(p => p.id === id)!.fen });
    const s = at('stalemate'); s.play('Qf7'); expect(s.result().kind).toBe('stalemate');
    const m = at('stalemate'); m.play('Qf8'); expect(m.result().kind).toBe('checkmate');
    const r = at('mate1'); r.play('Rd8'); expect(r.result().kind).toBe('checkmate');
    const i = at('insufficient'); i.play('Bxd5'); i.play('Kxd5'); expect(i.result()).toEqual({ kind: 'draw', reason: 'insufficient-material' });
    const e = at('ep'); expect(e.play({ from: 'e5', to: 'd6' })?.isEnPassant()).toBe(true);
    const c = at('castle'); expect(c.play('O-O')).not.toBeNull();
    const c2 = at('castle'); expect(c2.play('O-O-O')).not.toBeNull();
  });
});

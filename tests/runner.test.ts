import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { collectDests, collectMove, collectStart, goalStatus, judgeMove, pickText, starsFor } from '../src/core/lessons/runner';

describe('lesson runner', () => {
  it('picks text by level band with fallbacks', () => {
    expect(pickText('x', 1)).toBe('x');
    expect(pickText({ k: 'kid', m: 'mid' }, 1)).toBe('kid');
    expect(pickText({ k: 'kid', m: 'mid' }, 4)).toBe('mid');
    expect(pickText({ k: 'kid', m: 'mid' }, 6)).toBe('mid');
    expect(pickText({ m: 'mid' }, 1)).toBe('mid');
    expect(pickText({ a: 'adv', k: 'kid' }, 3)).toBe('kid');
  });
  it('judges learner moves (accept list, acceptAny, feedback)', () => {
    const c = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    const m = c.move('Rd8');
    expect(judgeMove({ accept: ['Rd8#'] }, m, c).ok).toBe(true);
    expect(judgeMove({ acceptAny: 'mate' }, m, c).ok).toBe(true);
    const d = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    const m2 = d.move('Rd7');
    expect(judgeMove({ accept: ['Rd8'], feedback: { Rd7: 'no' } }, m2, d)).toEqual({ ok: false, feedback: 'no' });
  });
  it('runs the collect mini-game without kings, opponent passing', () => {
    let s = collectStart({ type: 'collect', fen: '8/8/p7/8/8/8/8/R7 w - - 0 1', prompt: '', targets: ['a6', 'h6'], success: '' });
    expect(collectDests(s).get('a1')).toContain('a6');
    expect(collectDests(s).get('a1')).not.toContain('a7'); // blocked by the pawn
    s = collectMove(s, 'a1', 'a6')!;
    expect(s.remaining).toEqual(['h6']);
    expect(collectMove(s, 'a6', 'b7')).toBeNull(); // rook cannot move diagonally
    s = collectMove(s, 'a6', 'h6')!;
    expect(s.remaining).toEqual([]);
    expect(s.moves).toBe(2);
  });
  it('evaluates playout goals', () => {
    const ctx = { learner: 'w' as const, learnerMoves: 1, startMaterialDiff: 0 };
    const mate = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'); mate.move('Rd8');
    expect(goalStatus({ kind: 'mate' }, mate, ctx)).toBe('success');
    expect(goalStatus({ kind: 'mate', within: 1 }, new Chess(), ctx)).toBe('fail');
    const stale = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(goalStatus({ kind: 'mate' }, stale, ctx)).toBe('fail');
    expect(goalStatus({ kind: 'draw' }, stale, ctx)).toBe('success');
    expect(goalStatus({ kind: 'survive', moves: 5 }, new Chess(), { ...ctx, learnerMoves: 5 })).toBe('success');
    expect(goalStatus({ kind: 'win-material', amount: 3, within: 4 }, new Chess('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), { ...ctx, startMaterialDiff: 2 })).toBe('success');
  });
  it('gives stars generously for young learners', () => {
    expect(starsFor(0, false)).toBe(3);
    expect(starsFor(1, false)).toBe(3);
    expect(starsFor(3, false)).toBe(2);
    expect(starsFor(8, false)).toBe(1);
    expect(starsFor(0, true)).toBe(2);
  });
});

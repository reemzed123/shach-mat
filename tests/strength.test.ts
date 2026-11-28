import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { humanPick, LEVELS, naturalness } from '../src/core/engine/strength';
import type { PvLine } from '../src/core/engine/uci';

const line = (multipv: number, cp: number, move: string): PvLine => ({ multipv, depth: 2, score: { cp }, pv: [move] });
const seq = (...xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };
const P = { depth: 1, multipv: 4, temp: 4, careless: 0.2 };

describe('human-like move picker', () => {
  it('always returns a legal move', () => {
    const c = new Chess();
    for (let i = 0; i < 200; i++) {
      const uci = humanPick(c, [line(1, 30, 'e2e4'), line(2, 20, 'd2d4')], P)!;
      expect(c.moves({ verbose: true }).some(m => m.from + m.to + (m.promotion ?? '') === uci)).toBe(true);
    }
  });
  it('picks the clearly best move far more often than a losing one', () => {
    const c = new Chess();
    const lines = [line(1, 50, 'e2e4'), line(2, -600, 'g1h3')];
    let best = 0;
    for (let i = 0; i < 500; i++) if (humanPick(c, lines, { ...P, careless: 0 }) === 'e2e4') best++;
    expect(best).toBeGreaterThan(490);
  });
  it('never under-promotes', () => {
    const c = new Chess('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    for (let i = 0; i < 200; i++) {
      const uci = humanPick(c, [line(1, 900, 'a7a8b'), line(2, 900, 'a7a8n')], P)!;
      if (uci.startsWith('a7a8')) expect(uci).toBe('a7a8q');
    }
  });
  it('careless moves come from natural-looking moves (captures weigh a lot)', () => {
    const c = new Chess('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1'); // Rxd5 available
    const rxd5 = c.moves({ verbose: true }).find(m => m.san === 'Rxd5')!;
    const kf2 = c.moves({ verbose: true }).find(m => m.san === 'Kf2')!;
    expect(naturalness(c, rxd5)).toBeGreaterThan(10 * naturalness(c, kf2));
  });
  it('uses the careless branch only when the dice say so', () => {
    const c = new Chess();
    // first random number 0.99 > careless → engine candidates; then 0 → first candidate
    expect(humanPick(c, [line(1, 30, 'e2e4')], P, seq(0.99, 0))).toBe('e2e4');
  });
  it('returns null when there are no legal moves', () => {
    expect(humanPick(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), [], P)).toBeNull();
  });
  it('defines six levels, human picker for 1–4 and built-in for 5–6', () => {
    expect(LEVELS.map(l => l.behaviour.kind)).toEqual(['human', 'human', 'human', 'human', 'builtin', 'builtin']);
  });
});

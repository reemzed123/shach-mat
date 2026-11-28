import { describe, expect, it } from 'vitest';
import { parseBestMove, parseInfo, winPercent } from '../src/core/engine/uci';

describe('UCI parsing', () => {
  it('parses info lines with cp and mate scores', () => {
    expect(parseInfo('info depth 12 seldepth 15 multipv 2 score cp -34 nodes 1000 nps 5 time 3 pv e7e5 g1f3')).toEqual({ multipv: 2, depth: 12, score: { cp: -34 }, pv: ['e7e5', 'g1f3'], nodes: 1000 });
    expect(parseInfo('info depth 5 multipv 1 score mate 2 nodes 10 pv d1h5 g7g6')?.score).toEqual({ mate: 2 });
    expect(parseInfo('info string hello')).toBeNull();
    expect(parseInfo('info depth 9 score cp 20 lowerbound nodes 4 pv e2e4')).toBeNull();
  });
  it('parses bestmove', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('info x')).toBeUndefined();
  });
  it('maps scores to win percentage', () => {
    expect(winPercent({ cp: 0 })).toBe(50);
    expect(winPercent({ mate: 3 })).toBeGreaterThan(97);
    expect(winPercent({ mate: -1 })).toBeLessThan(3);
  });
});

import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { classifyMove, qualityOf, type Finding } from '../src/core/tutor/classify';
import { explainReview } from '../src/core/tutor/explain';
import type { PvLine } from '../src/core/engine/uci';
import { materialSwing, nullMoveFen, pawnStructure, winningCaptures, mateInOne, forkTargets } from '../src/core/analysis/facts';

const L = (pv: string[], score: { cp: number } | { mate: number }): PvLine => ({ multipv: 1, depth: 12, pv, score });
function review(fen: string, san: string, before: PvLine[], after: PvLine[]) {
  const c = new Chess(fen);
  const move = c.move(san);
  return classifyMove({ fenBefore: fen, move, before, after });
}
const kinds = (fs: Finding[]) => fs.map(f => f.kind);

describe('facts', () => {
  it('material swing along a line', () => {
    expect(materialSwing('4k3/8/2p5/1N6/8/8/8/4K3 b - - 0 1', ['c6b5'], 'w').swing).toBe(-3);
  });
  it('null move and winning captures', () => {
    expect(nullMoveFen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1')).toContain(' b ');
    expect(nullMoveFen('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1')).toBeNull(); // white in check
    const caps = winningCaptures('4k3/8/8/n7/8/8/8/1R2K3 b - - 0 1', 'w'); // white to "move again"
    expect(caps).toHaveLength(0);
    expect(winningCaptures('4k3/8/8/nR6/8/8/8/4K3 b - - 0 1', 'w')[0]).toMatchObject({ to: 'a5', target: 'n', gain: 3 });
  });
  it('mate in one and forks', () => {
    expect(mateInOne('6k1/5ppp/8/8/8/8/8/3RK3 b - - 0 1', 'w')).toEqual(['Rd8#']);
    const c = new Chess('r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1');
    expect(forkTargets(c, 'c7').sort()).toEqual(['a8', 'e8']);
  });
  it('pawn structure', () => {
    const ps = pawnStructure(new Chess('4k3/8/8/8/8/2P5/P1P5/4K3 w - - 0 1'), 'w');
    expect(ps.doubled).toEqual(['c']);
    expect([...ps.isolated].sort()).toEqual(['a2', 'c2', 'c3']); // no pawns on the b and d files
  });
});

describe('classifier', () => {
  it('quality thresholds', () => {
    expect(qualityOf(0, true)).toBe('best');
    expect(qualityOf(5, false)).toBe('good');
    expect(qualityOf(15, false)).toBe('inaccuracy');
    expect(qualityOf(25, false)).toBe('mistake');
    expect(qualityOf(40, false)).toBe('blunder');
  });

  it('moved a piece to an attacked square', () => {
    const r = review('4k3/8/2p5/8/8/2N5/8/4K3 w - - 0 1', 'Nb5', [L(['c3e4'], { cp: 250 })], [L(['c6b5'], { cp: 150 })]);
    expect(r.quality).toBe('blunder');
    expect(r.findings[0]).toMatchObject({ kind: 'hanging', cause: 'moved-piece', piece: 'n', square: 'b5', capture: 'cxb5' });
    const e = explainReview(r, 1);
    expect(e.headline).toContain('טעות');
    expect(e.lines.join(' ')).toContain('הפרש');
    expect(e.marks.squares).toContainEqual({ square: 'b5', kind: 'threat' });
  });

  it('removed a defender', () => {
    // Nd4 attacked by the queen and defended by the c3 pawn; c3-c4 removes the defence
    const r = review('3qk3/8/8/8/3N4/2P5/8/4K3 w - - 0 1', 'c4', [L(['d4f5'], { cp: 0 })], [L(['d8d4'], { cp: 300 })]);
    expect(r.findings[0]).toMatchObject({ kind: 'hanging', cause: 'removed-defender', square: 'd4', defenderFrom: 'c3' });
    expect(explainReview(r, 4).lines[0]).toContain('הוריד את ההגנה');
  });

  it('ignored an existing threat', () => {
    const r = review('4k3/8/2p5/1N6/8/8/8/4K3 w - - 0 1', 'Ke2', [L(['b5d4'], { cp: 250 })], [L(['c6b5'], { cp: 150 })]);
    expect(r.findings[0]).toMatchObject({ kind: 'hanging', cause: 'ignored-threat', square: 'b5' });
  });

  it('allowed mate', () => {
    // after Ra7 the rook cannot return to the first rank: Rd1 is mate
    const fen = '3r2k1/8/8/8/8/8/5PPP/R5K1 w - - 0 1';
    const check = new Chess(fen); check.move('Ra7'); expect(check.move('Rd1').san).toBe('Rd1#');
    const r = review(fen, 'Ra7', [L(['h2h3'], { cp: 0 })], [L(['d8d1'], { mate: 1 })]);
    expect(r.findings[0]).toMatchObject({ kind: 'allows-mate', mateIn: 1, line: ['Rd1#'] });
    expect(explainReview(r, 1).lines[0]).toContain('**מט**');
  });

  it('missed free material', () => {
    const r = review('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'Kf2', [L(['d1d5', 'e8e7'], { cp: 500 })], [L(['d5d1'], { cp: 400 })]);
    expect(kinds(r.findings)).toContain('missed-material');
    const m = r.findings.find(f => f.kind === 'missed-material')!;
    expect(m).toMatchObject({ move: 'Rxd5', target: 'q', targetSquare: 'd5' });
    expect(explainReview(r, 1).lines.join(' ')).toContain('מלכה');
  });

  it('allowed a fork', () => {
    // Black Ne4 can jump to f2 forking Rd1 and Kh1... set up: white Kh1, Rd1, black knight g4
    const fen = '6k1/8/8/8/6n1/8/7P/3R3K w - - 0 1';
    const r = review(fen, 'h3', [L(['d1d4'], { cp: 300 })], [L(['g4f2', 'h1g2', 'f2d1'], { cp: 200 })]);
    expect(r.findings[0]).toMatchObject({ kind: 'allows-fork', square: 'f2' });
  });

  it('allowed a discovered attack', () => {
    // The black bishop d5 hides the rook d8 (protected by its king). White ignores it (a3); ...Bc4 uncovers Rd8 on the queen.
    const fen = '3rk3/8/8/3b4/8/8/P7/3Q2K1 w - - 0 1';
    const check = new Chess(fen); check.move('a3'); check.move('Bc4');
    expect(check.attackers('d1', 'b')).toContain('d8');
    const r = review(fen, 'a3', [L(['d1d5'], { cp: 0 })], [L(['d5c4', 'd1d8', 'e8d8'], { cp: 600 })]);
    expect(r.findings).toContainEqual(expect.objectContaining({ kind: 'allows-discovered', revealer: 'd8', target: 'd1', targetPiece: 'q' }));
    expect(explainReview(r, 1).lines.join(' ')).toContain('גילוי התקפה');
  });

  it('good move that creates a threat', () => {
    const r = review('4k3/8/8/n7/8/8/8/1R2K3 w - - 0 1', 'Rb5', [L(['b1b5'], { cp: 100 })], [L(['a5c6'], { cp: -100 })]);
    expect(r.quality).toBe('best');
    expect(r.findings).toContainEqual(expect.objectContaining({ kind: 'creates-threat', target: 'n', targetSquare: 'a5' }));
    expect(explainReview(r, 1).lines.join(' ')).toContain('מכין איום');
  });

  it('positional: unclear reasons are stated as such, not invented', () => {
    const r = review('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'a3', [L(['e2e4'], { cp: 40 })], [L(['e7e5'], { cp: 250 })]);
    const pos = r.findings.find(f => f.kind === 'positional') as Extract<Finding, { kind: 'positional' }>;
    expect(pos.facts).toEqual([{ fact: 'unclear' }]);
    expect(explainReview(r, 4).lines.join(' ')).toContain('לא נמצאה סיבה פשוטה');
  });

  it('positional: lost castling right is a concrete fact, phrased as a possible reason', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    const r = review(fen, 'Ke2', [L(['f1b5'], { cp: 40 })], [L(['g8f6'], { cp: 250 })]);
    const pos = r.findings.find(f => f.kind === 'positional') as Extract<Finding, { kind: 'positional' }>;
    expect(pos.facts).toContainEqual({ fact: 'lost-castling' });
    expect(explainReview(r, 3).lines.join(' ')).toContain('סיבה אפשרית');
  });

  it('shows the expected continuation for tactical mistakes from level 3, not for young children', () => {
    const r = review('4k3/8/2p5/8/8/2N5/8/4K3 w - - 0 1', 'Nb5', [L(['c3e4'], { cp: 250 })], [L(['c6b5', 'e1d2', 'b5b4'], { cp: 150 })]);
    expect(explainReview(r, 4).lines.join(' ')).toContain('ההמשך הצפוי');
    expect(explainReview(r, 1).lines.join(' ')).not.toContain('ההמשך הצפוי');
  });

  it('every explanation uses valid markup', () => {
    const r = review('4k3/8/2p5/8/8/2N5/8/4K3 w - - 0 1', 'Nb5', [L(['c3e4'], { cp: 250 })], [L(['c6b5'], { cp: 150 })]);
    for (const lvl of [1, 3, 6] as const) for (const t of [explainReview(r, lvl).headline, ...explainReview(r, lvl).lines]) {
      for (const m of t.matchAll(/\{([^}]*)\}/g)) expect(m[1]).toMatch(/^([wb]:\S+|[a-h][1-8])$/);
    }
  });
});

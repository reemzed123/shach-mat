/**
 * Content validation: every lesson must be playable and every factual claim checkable here.
 * A lesson that fails these tests must not ship.
 */
import { describe, expect, it } from 'vitest';
import { Chess, type Square } from 'chess.js';
import { ALL_LESSONS, COURSES, getLesson } from '../src/content/registry';
import type { LText, Lesson, MovesStep, Step } from '../src/core/lessons/types';
import { collectMove, collectStart, judgeMove, loadPosition, pickText, stripSan, type CollectState } from '../src/core/lessons/runner';

const SAN_RE = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$/;

function texts(t: LText | undefined): string[] {
  if (!t) return [];
  return typeof t === 'string' ? [t] : Object.values(t).filter(Boolean) as string[];
}

function stepTexts(s: Step): LText[] {
  const out: (LText | undefined)[] = [];
  switch (s.type) {
    case 'explain': out.push(s.text); break;
    case 'demo': out.push(s.text, ...s.moves.map(m => m.text)); break;
    case 'squares': out.push(s.prompt, s.success, ...Object.values(s.wrong ?? {})); break;
    case 'choice': out.push(s.prompt, ...s.options.flatMap(o => [o.text, o.feedback])); break;
    case 'moves': out.push(s.prompt, s.success, ...s.line.flatMap(p => [p.after, p.afterReply, p.wrong, ...(p.hints ?? []), ...Object.values(p.feedback ?? {})])); break;
    case 'collect': out.push(s.prompt, s.success); break;
    case 'plan': out.push(s.prompt, ...s.options.flatMap(o => [o.title, o.summary, ...o.pros, ...o.cons])); break;
    case 'playout': out.push(s.prompt, s.success, s.fail); break;
  }
  return out.filter((x): x is LText => x !== undefined);
}

const legalPosition = (fen: string) => { new Chess(fen); return true; };
const hasMateInOne = (c: Chess) => c.moves().some(m => { const x = new Chess(c.fen()); x.move(m); return x.isCheckmate(); });
const attackedEnemies = (fen: string, from: Square) => {
  const c = loadPosition(fen);
  const owner = c.get(from)!.color;
  if (c.turn() !== owner) c.load(fen.replace(/ [wb] /, ` ${owner} `), { skipValidation: true });
  return c.moves({ square: from, verbose: true }).filter(m => m.captured).map(m => m.to).sort();
};

/** Plays the main line of a moves step: first accepted move + replies. Returns positions before each learner ply. */
function walkLine(step: MovesStep): Chess[] {
  let pos = loadPosition(step.fen);
  const before: Chess[] = [];
  for (const ply of step.line) {
    before.push(new Chess(pos.fen()));
    for (const alt of ply.accept ?? []) expect(() => new Chess(pos.fen()).move(alt), `accept ${alt}`).not.toThrow();
    for (const bad of Object.keys(ply.feedback ?? {})) {
      const legal = pos.moves().map(stripSan);
      expect(legal, `feedback key "${bad}" must be a legal move (else it never shows)`).toContain(bad);
    }
    const main = ply.accept?.[0];
    if (!main) { expect(ply.acceptAny).toBeDefined(); break; }
    const m = pos.move(main);
    expect(judgeMove(ply, m, pos).ok).toBe(true);
    if (ply.reply) pos.move(ply.reply);
  }
  return before;
}

/** Minimal number of moves to collect all targets (BFS). */
function collectOptimum(state: CollectState): number {
  const key = (s: CollectState) => s.fen.split(' ')[0] + '|' + [...s.remaining].sort().join(',');
  const seen = new Set([key(state)]);
  let frontier = [state];
  for (let depth = 0; depth < 20; depth++) {
    const next: CollectState[] = [];
    for (const s of frontier) {
      if (!s.remaining.length) return depth;
      const c = new Chess(s.fen, { skipValidation: true });
      for (const m of c.moves({ verbose: true })) {
        if (m.color !== 'w') continue;
        const n = collectMove(s, m.from, m.to)!;
        const k = key(n);
        if (!seen.has(k)) { seen.add(k); next.push(n); }
      }
    }
    frontier = next;
  }
  return Infinity;
}

describe('catalogue', () => {
  it('has unique lesson ids and valid prerequisites', () => {
    const ids = ALL_LESSONS.map(l => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of ALL_LESSONS) for (const p of l.prerequisites ?? []) expect(ids, `${l.id} prerequisite`).toContain(p);
    for (const c of COURSES) for (const l of c.lessons) expect(l.course).toBe(c.id);
  });
});

describe.each(ALL_LESSONS.map(l => [l.id, l] as [string, Lesson]))('lesson %s', (_id, lesson) => {
  it('has a beginning, at least one task, and sensible levels', () => {
    expect(lesson.steps.length).toBeGreaterThan(2);
    expect(lesson.steps.some(s => s.type !== 'explain' && s.type !== 'demo')).toBe(true);
    expect(lesson.levels[0]).toBeLessThanOrEqual(lesson.levels[1]);
  });

  it('provides child-friendly text when meant for young learners', () => {
    if (lesson.levels[0] > 2) return;
    for (const s of lesson.steps) for (const t of stepTexts(s)) {
      if (typeof t === 'object') expect(t.k ?? t.m, `${lesson.id}: text needs a k/m variant`).toBeTruthy();
      expect(pickText(t, 1).length).toBeGreaterThan(0);
    }
  });

  it('uses valid markup in all texts', () => {
    for (const s of lesson.steps) for (const t of stepTexts(s)) for (const str of texts(t)) {
      for (const m of str.matchAll(/\{([^}]*)\}/g)) {
        const tok = m[1];
        if (/^[wb]:/.test(tok)) expect(tok.slice(2), `SAN in "${str}"`).toMatch(SAN_RE);
        else expect(tok, `square token in "${str}"`).toMatch(/^[a-h][1-8]$/);
      }
      expect(str.split('**').length % 2, `unbalanced ** in "${str}"`).toBe(1);
    }
  });

  it.each(lesson.steps.map((s, i) => [i, s] as [number, Step]))('step %i is valid', (_i, s) => {
    switch (s.type) {
      case 'explain': if (s.fen) loadPosition(s.fen); break;
      case 'demo': {
        const pos = loadPosition(s.fen);
        for (const m of s.moves) expect(() => pos.move(m.san), m.san).not.toThrow();
        break;
      }
      case 'squares':
        loadPosition(s.fen);
        expect(new Set(s.answer).size).toBe(s.answer.length);
        for (const sq of [...s.answer, ...Object.keys(s.wrong ?? {}).filter(k => k !== 'default')]) expect(sq).toMatch(/^[a-h][1-8]$/);
        for (const sq of Object.keys(s.wrong ?? {})) expect(s.answer, 'a "wrong" square cannot be an answer').not.toContain(sq);
        break;
      case 'choice':
        if (s.fen) loadPosition(s.fen);
        expect(s.options.filter(o => o.correct).length).toBeGreaterThan(0);
        break;
      case 'moves':
        expect(legalPosition(s.fen)).toBe(true);
        walkLine(s);
        break;
      case 'collect': {
        const opt = collectOptimum(collectStart(s));
        expect(opt, 'all targets must be reachable').toBeLessThan(Infinity);
        if (s.par !== undefined) expect(s.par, 'par must equal the true optimum').toBe(opt);
        break;
      }
      case 'plan': {
        expect(legalPosition(s.fen)).toBe(true);
        expect(s.options.filter(o => o.verdict === 'best')).toHaveLength(1);
        for (const o of s.options) { const p = new Chess(s.fen); for (const m of o.line ?? []) expect(() => p.move(m), m).not.toThrow(); }
        break;
      }
      case 'playout':
        expect(legalPosition(s.fen)).toBe(true);
        expect(new Chess(s.fen).isGameOver()).toBe(false);
        break;
    }
  });
});

// ---------------------------------------------------------------- factual claims in specific lessons

const step = <T extends Step['type']>(id: string, i: number, type: T) => {
  const s = getLesson(id)!.steps[i];
  expect(s.type).toBe(type);
  return s as Extract<Step, { type: T }>;
};

describe('factual claims', () => {
  it('rook: answer = pieces the rook can capture; f6 is not one of them', () => {
    const s = step('basics.rook', 4, 'squares');
    expect([...s.answer].sort()).toEqual(attackedEnemies(s.fen, 'd4'));
  });
  it('rook: the knight on a7 is undefended', () => {
    const c = new Chess(step('basics.rook', 6, 'moves').fen);
    expect(c.attackers('a7', 'b')).toEqual([]);
  });
  it('bishop: the c1 bishop cannot move in the starting position', () => {
    expect(new Chess().moves({ square: 'c1' })).toEqual([]);
  });
  it('queen: answer = pieces the queen can capture', () => {
    const s = step('basics.queen', 2, 'squares');
    expect([...s.answer].sort()).toEqual(attackedEnemies(s.fen, 'd4'));
  });
  it('queen: after the early Qh5, Nc6 / Nf6 are legal developing moves for Black', () => {
    const c = new Chess(step('basics.queen', 3, 'explain').fen!);
    expect(c.moves()).toEqual(expect.arrayContaining(['Nc6', 'Nf6']));
  });
  it('king: answers are exactly the legal king moves', () => {
    const all = step('basics.king', 1, 'squares');
    expect([...all.answer].sort()).toEqual(loadPosition(all.fen).moves({ square: 'e4', verbose: true }).map(m => m.to).sort());
    const rook = step('basics.king', 2, 'squares');
    expect([...rook.answer].sort()).toEqual(new Chess(rook.fen).moves({ square: 'e1', verbose: true }).map(m => m.to).sort());
  });
  it('knight: answers are exactly the legal knight moves', () => {
    const s = step('basics.knight', 1, 'squares');
    expect([...s.answer].sort()).toEqual(loadPosition(s.fen).moves({ square: 'd4', verbose: true }).map(m => m.to).sort());
    const b1 = step('basics.knight', 2, 'squares');
    expect([...b1.answer].sort()).toEqual(new Chess(b1.fen).moves({ square: 'b1', verbose: true }).map(m => m.to).sort());
    const c = loadPosition('8/8/8/8/3N4/8/8/N7 w - - 0 1');
    expect(c.moves({ square: 'a1' })).toHaveLength(2);
    expect(c.moves({ square: 'd4' })).toHaveLength(8);
  });

  describe('thinking.threats', () => {
    const l = 'thinking.threats';
    it('the demo reaches the exercise position', () => {
      const d = step(l, 1, 'demo');
      const c = new Chess(d.fen);
      for (const m of d.moves) c.move(m.san);
      expect(c.fen()).toBe(step(l, 2, 'squares').fen);
    });
    it('queen on h5 attacks exactly e5, f7, h7; e5 is defended by Nc6, h7 by Rh8', () => {
      const s = step(l, 2, 'squares');
      expect([...s.answer].sort()).toEqual(attackedEnemies(s.fen, 'h5'));
      const c = new Chess(s.fen);
      expect(c.attackers('e5', 'b')).toContain('c6');
      expect(c.attackers('h7', 'b')).toContain('h8');
      expect(c.attackers('f7', 'w').sort()).toEqual(['c4', 'h5']);
    });
    it('Qxf7 would be mate', () => {
      const c = new Chess(step(l, 2, 'squares').fen);
      c.setTurn('w');
      c.move('Qxf7');
      expect(c.isCheckmate()).toBe(true);
    });
    for (const idx of [4, 5]) {
      it(`step ${idx}: accepted moves stop mate in 1; default-feedback moves allow it; "mate" feedback is true`, () => {
        const s = step(l, idx, 'moves');
        const ply = s.line[0];
        const pos = new Chess(s.fen);
        for (const san of pos.moves()) {
          const after = new Chess(s.fen); after.move(san);
          const key = stripSan(san);
          if (ply.accept!.includes(key)) expect(hasMateInOne(after), `${san} should stop mate`).toBe(false);
          else if (!ply.feedback?.[key]) expect(hasMateInOne(after), `${san} gets the default "allows mate" feedback`).toBe(true);
          else if (['Nf6', 'd6'].includes(key) && idx === 4) expect(hasMateInOne(after), `${san} feedback says it allows mate`).toBe(true);
        }
      });
    }
    it('step 5 position = 3...g6 4.Qf3', () => {
      const c = new Chess(step(l, 2, 'squares').fen);
      c.move('g6'); c.move('Qf3');
      expect(c.fen()).toBe(step(l, 5, 'moves').fen);
    });
  });

  describe('thinking.candidates', () => {
    const l = 'thinking.candidates';
    it('attacked white pieces are exactly d1 and f3; f3 is defended', () => {
      const s = step(l, 1, 'squares');
      const c = new Chess(s.fen);
      const attacked = (['d1', 'f3', 'f2', 'g2', 'h2', 'g1'] as Square[]).filter(sq => c.attackers(sq, 'b').length);
      expect(attacked.sort()).toEqual([...s.answer].sort());
      expect(c.attackers('f3', 'w').length).toBeGreaterThan(0);
    });
    it('Nxe5 loses the queen to Rxd1+, Qxd8 is mate', () => {
      const fen = step(l, 3, 'moves').fen;
      const a = new Chess(fen); a.move('Nxe5'); expect(a.move('Rxd1').san).toBe('Rxd1#');
      const b = new Chess(fen); b.move('Qxd8'); expect(b.isCheckmate()).toBe(true);
    });
  });

  it('two-moves: Ra5 is a check on the 5th rank, Rd1 a check that wins nothing', () => {
    const fen = step('thinking.two-moves', 2, 'moves').fen;
    const a = new Chess(fen); expect(a.move('Ra5').san).toBe('Ra5+');
    const b = new Chess(fen); expect(b.move('Rd1').san).toBe('Rd1+');
    // after Rd1+ no capture of the queen is possible next move whatever the king does
    for (const k of b.moves()) { const x = new Chess(b.fen()); x.move(k); expect(x.moves().some(m => m.includes('xh5'))).toBe(false); }
  });

  it('plan: the ladder line ends in mate', () => {
    const s = step('thinking.plan', 1, 'plan');
    const c = new Chess(s.fen);
    for (const m of s.options[0].line!) c.move(m);
    expect(c.isCheckmate()).toBe(true);
  });

  it('fork: Nf6 is check and attacks the queen; Nc5 attacks the queen without check', () => {
    const fen = step('tactics.fork', 3, 'moves').fen;
    const a = new Chess(fen); a.move('Nf6');
    expect(a.inCheck()).toBe(true);
    expect(a.attackers('d7', 'w')).toContain('f6');
    const b = new Chess(fen); b.move('Nc5');
    expect(b.inCheck()).toBe(false);
    expect(b.attackers('d7', 'w')).toContain('c5');
  });
});

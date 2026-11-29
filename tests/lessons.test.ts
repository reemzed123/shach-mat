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
  const out: (LText | undefined)[] = [s.title];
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
    expect(lesson.steps.length).toBeGreaterThanOrEqual(2);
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

describe('factual claims – phase 5 content', () => {
  const mateIn1 = (c: Chess) => c.moves().filter(m => { const x = new Chess(c.fen()); x.move(m); return x.isCheckmate(); });
  /** true if after `first`, every reply allows mate in one */
  const forcesMateIn2 = (fen: string, first: string) => {
    const c = new Chess(fen); c.move(first);
    if (c.isCheckmate()) return true;
    return c.moves().every(r => { const x = new Chess(c.fen()); x.move(r); return mateIn1(x).length > 0; });
  };

  it('capture: undefended white pieces are exactly the answer', () => {
    const s = step('basics.capture', 1, 'squares');
    const c = loadPosition(s.fen);
    const undefended = c.board().flat().filter(x => x && x.color === 'w' && x.type !== 'k' && !c.attackers(x.square, 'w').length).map(x => x!.square).sort();
    expect(undefended).toEqual([...s.answer].sort());
  });
  it('capture: accepted moves save the knight; others leave it en prise', () => {
    // step 2: any move that leaves the knight safe; step 3: the knight stays and the king defends it
    for (const idx of [2, 3]) {
      const s = step('basics.capture', idx, 'moves');
      for (const san of new Chess(s.fen).moves()) {
        const c = new Chess(s.fen); const m = c.move(san);
        const sq = (m.piece === 'n' ? m.to : 'c3') as Square;
        const safe = !c.attackers(sq, 'b').length || c.attackers(sq, 'w').length > 0;
        const expected = idx === 2 ? safe : m.piece === 'k' && c.attackers('c3', 'w').length > 0;
        expect(s.line[0].accept!.includes(stripSan(san)), san).toBe(expected);
      }
    }
  });
  it('values: e5 is defended by d6, the h4 knight is not defended', () => {
    const c = new Chess(step('basics.values', 4, 'moves').fen);
    expect(c.attackers('e5', 'b')).toContain('d6');
    expect(c.attackers('h4', 'b')).toEqual([]);
  });
  it('check: Be3 is the only block; Rxe1 is the only legal move', () => {
    const b = new Chess(step('basics.check', 1, 'moves').fen);
    expect(b.moves().filter(m => m.startsWith('B'))).toEqual(['Be3']);
    expect(new Chess(step('basics.check', 2, 'moves').fen).moves()).toEqual(['Rxe1']);
  });
  it('check: mate exists where promised, Qf7 is stalemate', () => {
    for (const i of [4, 5, 7]) expect(mateIn1(new Chess(step('basics.check', i, 'moves').fen)).length).toBeGreaterThan(0);
    const c = new Chess(step('basics.check', 7, 'moves').fen); c.move('Qf7'); expect(c.isStalemate()).toBe(true);
    expect(new Chess(step('basics.check', 3, 'explain').fen!).isCheckmate()).toBe(true);
    expect(new Chess(step('basics.check', 6, 'explain').fen!).isStalemate()).toBe(true);
  });
  it('castling: short is illegal, long is legal in the choice position', () => {
    const c = new Chess(step('basics.castling', 4, 'choice').fen!);
    expect(c.moves()).toContain('O-O-O');
    expect(c.moves()).not.toContain('O-O');
  });
  it('en passant: exf6 is an en-passant capture', () => {
    const c = new Chess(step('basics.en-passant', 2, 'moves').fen);
    expect(c.move('exf6').isEnPassant()).toBe(true);
  });
  it('draw lesson: K+B v K is insufficient; after Bxd5 Kxd5 the game is drawn', () => {
    expect(new Chess(step('basics.draw', 1, 'choice').fen!).isInsufficientMaterial()).toBe(true);
    const c = new Chess(step('basics.draw', 2, 'moves').fen); c.move('Bxd5'); c.move('Kxd5');
    expect(c.isDraw()).toBe(true);
  });
  it('mate-in-one practice: every puzzle has a mate in one and none is already over', () => {
    const l = getLesson('tactics.practice-mate1')!;
    for (const s of l.steps.filter(x => x.type === 'moves')) {
      const c = new Chess((s as MovesStep).fen);
      expect(c.isGameOver()).toBe(false);
      expect(mateIn1(c).length, (s as MovesStep).title).toBeGreaterThan(0);
    }
  });
  it('mate in two: accepted first moves force mate in two', () => {
    for (const i of [1, 2]) {
      const s = step('tactics.mate2', i, 'moves');
      expect(mateIn1(new Chess(s.fen))).toEqual([]); // not a mate in one
      for (const first of s.line[0].accept!) expect(forcesMateIn2(s.fen, first), first).toBe(true);
    }
  });
  it('pin: the knight is pinned; after d5 it is attacked and still cannot move', () => {
    const s = step('tactics.pin', 2, 'moves');
    const c = new Chess(s.fen);
    expect(c.moves({ square: 'c6' })).toEqual([]);
    c.move('d5'); expect(c.attackers('c6', 'w')).toContain('d5');
  });
  it('italian: positions match the move sequence; Ng5 loses to Qxg5', () => {
    const c = new Chess();
    for (const m of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']) c.move(m);
    expect(c.fen()).toBe(step('openings.italian', 3, 'demo').fen);
    c.move('Bc5'); expect(c.fen()).toBe(step('openings.italian', 5, 'plan').fen);
    c.move('Ng5'); expect(c.move('Qxg5').captured).toBe('n');
  });
});

describe('factual claims – openings and tactics expansion', () => {
  const mateIn1 = (c: Chess) => c.moves().filter(m => { const x = new Chess(c.fen()); x.move(m); return x.isCheckmate(); });
  const forcesMateIn2 = (fen: string, first: string) => {
    const c = new Chess(fen); c.move(first);
    return c.moves().every(r => { const x = new Chess(c.fen()); x.move(r); return mateIn1(x).length > 0; });
  };
  const after = (moves: string) => { const c = new Chess(); for (const m of moves.split(' ')) c.move(m); return c; };

  it('every opening: the practice line is the start of the main line', () => {
    for (const id of ['italian', 'ruy-lopez', 'queens-gambit', 'sicilian', 'french', 'caro-kann']) {
      const lesson = getLesson(`openings.${id}`)!;
      const main = (lesson.steps[1] as Extract<Step, { type: 'demo' }>).moves.map(m => m.san);
      const practice = lesson.steps.find(s => s.type === 'moves') as MovesStep;
      const offset = practice.fen.split(' ')[1] === 'b' ? 1 : 0; // Black practices from 1.e4
      const seq = practice.line.flatMap(p => [p.accept![0], ...(p.reply ? [p.reply] : [])]);
      expect(seq.slice(0, main.length - offset), id).toEqual(main.slice(offset, offset + seq.length));
    }
  });
  it('ruy lopez: after the exchange, Nxe5 is met by Qd4 hitting e5 and e4', () => {
    const c = after('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4');
    expect(c.attackers('e5', 'b')).toContain('d4');
    expect(c.attackers('e4', 'b')).toContain('d4');
  });
  it("queen's gambit: in the trap line Qf3 attacks the rook on a8", () => {
    const c = after('d4 d5 c4 dxc4 e3 b5 a4 c6 axb5 cxb5 Qf3');
    expect(c.attackers('a8', 'w')).toContain('f3');
  });
  it('sicilian: c5 controls d4; in the plan, g5 drops a pawn to Bxg5', () => {
    expect(after('e4 c5').attackers('d4', 'b')).toContain('c5');
    const c = after('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 g5');
    expect(c.move('Bxg5').captured).toBe('p');
  });
  it("french: e6 blocks the c8 bishop's long diagonal; f8 bishop is free; caro: Bf5 hits the e4 knight", () => {
    const f = new Chess(after('e4 e6 d4 d5').fen().replace(' w ', ' b ')); // look at Black's pieces
    expect(f.get('e6')).toEqual({ type: 'p', color: 'b' });
    expect(f.moves({ square: 'c8' })).toEqual(['Bd7']);
    expect(f.moves({ square: 'f8' }).length).toBeGreaterThan(3);
    const k = after('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5');
    expect(k.attackers('e4', 'b')).toContain('f5');
  });
  it('discovered attack: Bd5/Bh7 give check, Bf5/Bc6 do not; Rxe7 then wins the queen', () => {
    const fen = step('tactics.discovered', 1, 'moves').fen;
    for (const [m, check] of [['Bd5', true], ['Bh7', true], ['Bf5', false], ['Bc6', false]] as const) {
      const c = new Chess(fen); c.move(m); expect(c.inCheck(), m).toBe(check);
      if (check) { c.move('Kh8'); expect(c.move('Rxe7').captured).toBe('q'); }
    }
  });
  it('double check: knight and rook both give check', () => {
    const s = step('tactics.discovered', 3, 'squares');
    expect(new Chess(s.fen).attackers('e8', 'w').sort()).toEqual([...s.answer].sort());
  });
  it('remove the defender: Bxf6 forces mate in two; Qxh7 is answered by Nxh7', () => {
    const fen = step('tactics.remove-defender', 1, 'moves').fen;
    expect(forcesMateIn2(fen, 'Bxf6')).toBe(true);
    expect(new Chess(fen).moves().filter(m => m !== 'Bxf6' && forcesMateIn2(fen, m))).toEqual([]); // the only solution
    const c = new Chess(fen); c.move('Qxh7'); expect(c.isCheckmate()).toBe(false); expect(c.move('Nxh7').captured).toBe('q');
    const d = new Chess(step('tactics.remove-defender', 2, 'choice').fen!); d.move('Rxd8'); expect(d.isCheckmate()).toBe(true);
  });
  it('mixed practice: each first move does what the text says', () => {
    const p = (i: number) => new Chess(step('tactics.practice-mixed', i, 'moves').fen);
    let c = p(1); c.move('Qd5'); expect(c.inCheck()).toBe(true); expect(c.attackers('a8', 'w')).toContain('d5');
    c = p(2); c.move('Re1'); expect(c.moves({ square: 'e5' }).every(m => /e[1-7]/.test(m.replace(/[+#x]/g, '').slice(-2)))).toBe(true);
    c = p(3); c.move('Bd3'); expect(c.inCheck()).toBe(true); expect(c.attackers('a6', 'w')).toContain('d3');
    c = p(3); c.move('Bc6'); expect(c.attackers('e8', 'w').length).toBe(2); expect(c.attackers('a6', 'w')).toEqual([]);
    c = p(4); c.move('Nc7'); expect(c.inCheck()).toBe(true); expect(c.attackers('a8', 'w')).toContain('c7');
    c = p(5); c.move('Ra5'); expect(c.inCheck()).toBe(true);
  });
});

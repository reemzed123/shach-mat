// Classifies every move of every game with a full-strength reference search.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { Chess } = require('../../node_modules/chess.js/dist/cjs/chess.js');
const { Engine, done } = require('./uci.cjs');
const games = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const DEPTH = process.argv[3] || '10';
const eng = new Engine(); await eng.init({ Hash: 32 });
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const cache = new Map();
async function evalFen(fen) {
  const key = fen.split(' ').slice(0, 4).join(' ');
  if (cache.has(key)) return cache.get(key);
  const c = new Chess(fen);
  let r;
  if (c.isCheckmate()) r = { cp: -100000, best: null };
  else if (c.isDraw() || c.isStalemate()) r = { cp: 0, best: null };
  else {
    const { best, out } = await eng.go(fen, `depth ${DEPTH}`);
    const info = out.filter(l => / score /.test(l)).at(-1) ?? '';
    const m = / score (cp|mate) (-?\d+)/.exec(info);
    let cp = 0; let mate = null;
    if (m) { if (m[1] === 'cp') cp = +m[2]; else { mate = +m[2]; cp = mate > 0 ? 100000 - mate : -100000 - mate; } }
    r = { cp, mate, best };
  }
  cache.set(key, r); return r;
}
const wp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1);
const stats = {};
const samples = {};
for (const g of games) {
  for (let i = 0; i < g.moves.length; i++) {
    const mv = g.moves[i];
    const before = await evalFen(mv.fen);
    const c = new Chess(mv.fen); c.move({ from: mv.uci.slice(0, 2), to: mv.uci.slice(2, 4), promotion: mv.uci[4] });
    const afterFen = c.fen();
    const after = await evalFen(afterFen);
    const moverCp = -after.cp;
    const loss = Math.max(0, wp(before.cp) - wp(moverCp));
    const cpl = Math.max(0, Math.min(1000, before.cp) - Math.min(1000, Math.max(-1000, moverCp)));
    const s = stats[mv.by] ??= { moves: 0, best: 0, cpl: 0, inacc: 0, mistake: 0, blunder: 0, hung: 0, allowedMate: 0, missedMate: 0, missedMaterial: 0, otherBlunder: 0, decidedMoves: 0 };
    // ignore positions already completely decided (both sides > 90% / < 10%) for error counting
    const decided = wp(before.cp) > 97 || wp(before.cp) < 3;
    s.moves++; if (mv.uci === before.best) s.best++;
    if (decided) { s.decidedMoves++; continue; }
    s.cpl += cpl;
    if (loss >= 30) s.blunder++; else if (loss >= 20) s.mistake++; else if (loss >= 10) s.inacc++;
    // typology (on mistakes and blunders)
    if (loss >= 20) {
      let type = 'otherBlunder';
      if (before.mate > 0 && !(after.mate < 0)) type = 'missedMate';
      else if (after.mate > 0) type = 'allowedMate';
      else if (after.best) {
        const cc = new Chess(afterFen); const reply = cc.move({ from: after.best.slice(0, 2), to: after.best.slice(2, 4), promotion: after.best[4] });
        if (reply.captured && VAL[reply.captured] >= 3) type = 'hung';
        else if (before.best) { const bc = new Chess(mv.fen); const bm = bc.move({ from: before.best.slice(0, 2), to: before.best.slice(2, 4), promotion: before.best[4] }); if (bm.captured && VAL[bm.captured] >= 3) type = 'missedMaterial'; }
      }
      s[type]++;
      (samples[mv.by] ??= []).push({ type, loss: Math.round(loss), san: mv.san, fen: mv.fen, best: before.best, ply: i, game: `${g.white}-${g.black}` });
    }
  }
}
const score = {};
for (const g of games) { for (const [n, pts] of [[g.white, g.result === '1-0' ? 1 : g.result === '0-1' ? 0 : 0.5], [g.black, g.result === '0-1' ? 1 : g.result === '1-0' ? 0 : 0.5]]) { (score[n] ??= { pts: 0, games: 0 }); score[n].pts += pts; score[n].games++; } }
const table = Object.entries(stats).map(([n, s]) => { const e = s.moves - s.decidedMoves; return {
  config: n, score: `${score[n].pts}/${score[n].games}`, acpl: Math.round(s.cpl / e), bestMove: (100 * s.best / s.moves).toFixed(0) + '%',
  'inacc%': (100 * s.inacc / e).toFixed(1), 'mistake%': (100 * s.mistake / e).toFixed(1), 'blunder%': (100 * s.blunder / e).toFixed(1),
  hung: s.hung, allowedMate: s.allowedMate, missedMate: s.missedMate, missedMat: s.missedMaterial, other: s.otherBlunder }; });
console.table(table);
writeFileSync(process.argv[4], JSON.stringify({ table, samples }, null, 1));
done(); process.exit(0);

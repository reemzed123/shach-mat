import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { Chess } = require('../../node_modules/chess.js/dist/cjs/chess.js');
const { Engine, done } = require('./uci.cjs');
const { humanPick } = require('./human.cjs');

const CONFIGS = JSON.parse(process.argv[2]);           // [{name, opts, limit}]
const GAMES_PER_PAIR = Number(process.argv[3] || 4);
const OUT = process.argv[4];
const OPENINGS = [[], ['e4','e5'], ['d4','d5'], ['e4','c5'], ['c4','e5'], ['e4','e6'], ['d4','Nf6','c4','e6'], ['Nf3','d5'], ['e4','c6'], ['e4','e5','Nf3','Nc6']];

const eng = new Engine(); await eng.init({ Hash: 16 });
const BASE = { 'Skill Level': 20, UCI_LimitStrength: false, UCI_Elo: 1320, MultiPV: 1 };
const engines = new Proxy({}, { get: () => eng });
let current = null;
async function use(cfg) { if (current !== cfg.name) { await eng.setopt({ ...BASE, ...cfg.opts }); current = cfg.name; } }

async function playGame(white, black, opening) {
  const g = new Chess();
  for (const m of opening) g.move(m);
  await eng.cmd(['ucinewgame', 'isready'], /^readyok/);
  const moves = [];
  while (!g.isGameOver() && g.history().length < 200) {
    const p = g.turn() === 'w' ? white : black;
    await use(p);
    let best;
    if (p.human) {
      const { out } = await eng.go(g.fen(), p.limit);
      const lines = new Map();
      for (const l of out) { const m = /multipv (\d+) score (cp|mate) (-?\d+).* pv (\S+)/.exec(l); if (m && !/bound/.test(l)) lines.set(+m[1], { [m[2]]: +m[3], pv: [m[4]] }); }
      best = humanPick(g, [...lines.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1]), p.human);
    } else best = (await eng.go(g.fen(), p.limit)).best;
    const fenBefore = g.fen();
    const mv = g.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] });
    moves.push({ by: p.name, fen: fenBefore, uci: best, san: mv.san });
  }
  let result = '1/2-1/2';
  if (g.isCheckmate()) result = g.turn() === 'w' ? '0-1' : '1-0';
  else if (!g.isGameOver()) result = 'adj';
  return { white: white.name, black: black.name, opening, moves, result, pgn: g.pgn() };
}

const games = [];
let k = 0;
for (let i = 0; i < CONFIGS.length; i++) for (let j = i + 1; j < CONFIGS.length; j++) for (let n = 0; n < GAMES_PER_PAIR; n++) {
  const [w, b] = n % 2 ? [CONFIGS[j], CONFIGS[i]] : [CONFIGS[i], CONFIGS[j]];
  const g = await playGame(w, b, OPENINGS[(k++) % OPENINGS.length]);
  games.push(g);
  process.stderr.write(`${g.white} vs ${g.black}: ${g.result} (${g.moves.length} plies)\n`);
}
writeFileSync(OUT, JSON.stringify(games));
done(); process.exit(0);

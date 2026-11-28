// Candidate "humanised" move picker (experiment version; TS port goes into strength.ts if adopted)
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const wp = cp => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp)))) - 1);
const toCp = l => l.mate !== undefined ? (l.mate > 0 ? 100000 - l.mate : -100000 - l.mate) : l.cp;

/** How "natural" a move looks to a beginner who does not check safety. */
function naturalness(chess, m) {
  let w = 1;
  if (m.captured) w += 2 + VAL[m.captured];                 // grabbing material is attractive
  if (m.san.includes('+')) w += 2;                           // checks are attractive
  if ((m.piece === 'n' || m.piece === 'b') && /[18]/.test(m.from[1])) w += 2;   // develop minor pieces
  if (m.piece === 'p' && /[de]/.test(m.from[0]) && /[27]/.test(m.from[1])) w += 2; // central pawns
  if (m.flags.includes('k') || m.flags.includes('q')) w += 2; // castle
  if (m.piece === 'k' && !m.flags.includes('k') && !m.flags.includes('q')) w *= 0.15; // aimless king walks
  if (m.piece === 'q' && chess.history().length < 10) w *= 0.6;
  const back = m.color === 'w' ? m.to[1] < m.from[1] : m.to[1] > m.from[1];
  if (back && !m.captured) w *= 0.4;                          // beginners rarely retreat
  return w;
}
const pick = (items, weights, rnd = Math.random) => { const t = weights.reduce((a, b) => a + b, 0); let r = rnd() * t; for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; } return items.at(-1); };

/** lines: engine MultiPV lines [{cp|mate, pv:[uci]}] for the side to move */
function humanPick(chess, lines, p, rnd = Math.random) {
  if (rnd() < p.careless) {
    const moves = chess.moves({ verbose: true }).filter(m => !m.promotion || m.promotion === 'q');
    const m = pick(moves, moves.map(x => naturalness(chess, x)), rnd);
    return m.from + m.to + (m.promotion ?? '');
  }
  const best = wp(toCp(lines[0]));
  const ws = lines.map(l => Math.exp(-(best - wp(toCp(l))) / p.temp));
  return pick(lines, ws, rnd).pv[0];
}
module.exports = { humanPick, naturalness };

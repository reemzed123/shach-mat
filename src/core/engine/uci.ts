/**
 * UCI protocol helpers – pure functions, no Worker dependency (unit-testable).
 */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined };

export interface PvLine {
  multipv: number;
  depth: number;
  score: Score;   // from the side to move's point of view
  pv: string[];   // UCI moves, e.g. ["e2e4", "e7e5"]
  nodes?: number;
}

/** Parses an "info ... pv ..." line. Returns null for lines without a principal variation. */
export function parseInfo(line: string): PvLine | null {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const tok = line.split(' ');
  const get = (k: string) => { const i = tok.indexOf(k); return i >= 0 ? tok[i + 1] : undefined; };
  if (tok.includes('lowerbound') || tok.includes('upperbound')) return null;
  const si = tok.indexOf('score');
  if (si < 0) return null;
  const score: Score = tok[si + 1] === 'mate' ? { mate: Number(tok[si + 2]) } : { cp: Number(tok[si + 2]) };
  return {
    multipv: Number(get('multipv') ?? 1),
    depth: Number(get('depth') ?? 0),
    score,
    pv: tok.slice(tok.indexOf('pv') + 1),
    nodes: get('nodes') ? Number(get('nodes')) : undefined,
  };
}

export function parseBestMove(line: string): string | null | undefined {
  if (!line.startsWith('bestmove')) return undefined;
  const m = line.split(' ')[1];
  return m && m !== '(none)' ? m : null;
}

/** Score as centipawns for sorting / win-probability (mate mapped to large values). */
export function scoreToCp(s: Score): number {
  if (s.mate !== undefined) return s.mate > 0 ? 100000 - s.mate : -100000 - s.mate;
  return s.cp;
}

/** Win probability (0..100) for the side to move – same logistic model used by Lichess. */
export function winPercent(s: Score): number {
  const cp = Math.max(-1000, Math.min(1000, scoreToCp(s)));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function negate(s: Score): Score {
  return s.mate !== undefined ? { mate: -s.mate } : { cp: -s.cp };
}

/** "e7e8q" → { from, to, promotion } */
export function uciToMove(uci: string) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: (uci[4] as 'q' | 'r' | 'b' | 'n' | undefined) };
}

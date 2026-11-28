/**
 * Engine – Stockfish (WASM, single-threaded "lite" build) running in a Web Worker.
 *
 * - One search at a time; a new request stops the previous one first.
 * - Positions are always sent as "start position + moves", so the engine sees the
 *   whole game history (needed for repetition draws), never a bare FEN.
 * - Strength handicaps are applied per request (see strength.ts).
 */
import { parseBestMove, parseInfo, type PvLine } from './uci';

export interface SearchRequest {
  startFen: string;
  moves: string[];            // UCI moves played from startFen
  depth?: number;
  movetime?: number;          // ms
  nodes?: number;
  multipv?: number;
  /** UCI options applied before this search (e.g. Skill Level). Reset to defaults otherwise. */
  options?: Record<string, string | number | boolean>;
  onInfo?: (lines: PvLine[]) => void;
}

export interface SearchResult {
  bestmove: string | null;    // null when there is no legal move
  lines: PvLine[];            // final line per multipv index, best first
}

const DEFAULT_OPTIONS: Record<string, string | number | boolean> = {
  'Skill Level': 20, UCI_LimitStrength: false, UCI_Elo: 1320, MultiPV: 1,
};

type Waiter = { test: (line: string) => boolean; resolve: (line: string) => void };

export class Engine {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private waiters: Waiter[] = [];
  private listeners = new Set<(line: string) => void>();
  private chain: Promise<unknown> = Promise.resolve();
  private searching = false;
  private appliedOptions: Record<string, string | number | boolean> = {};
  readonly url: string;

  constructor(url = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`) { this.url = url; }

  /** Loads the worker and completes the UCI handshake. Safe to call repeatedly. */
  init(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      this.worker = new Worker(this.url);
      this.worker.onmessage = (e: MessageEvent) => {
        const text = String(e.data);
        for (const line of text.split('\n')) this.onLine(line.trim());
      };
      this.worker.onerror = e => { console.error('engine error', e); };
      await this.request(['uci'], l => l === 'uciok');
      await this.applyOptions({ ...DEFAULT_OPTIONS, Hash: 16 });
    })();
    return this.ready;
  }

  /** Runs a search. Calls are serialised; an in-flight search is stopped first. */
  search(req: SearchRequest): Promise<SearchResult> {
    if (this.searching) this.post('stop');
    const job = this.chain.then(() => this.runSearch(req));
    this.chain = job.catch(() => undefined);
    return job;
  }

  /** Stops the current search (its promise still resolves with the best move so far). */
  stop() { if (this.searching) this.post('stop'); }

  async newGame() {
    await this.init();
    this.chain = this.chain.then(async () => { this.post('ucinewgame'); await this.request(['isready'], l => l === 'readyok'); });
    return this.chain;
  }

  terminate() {
    this.worker?.terminate();
    this.worker = null; this.ready = null; this.waiters = []; this.searching = false;
  }

  /** Raw line listener – for diagnostics. */
  onLineListener(fn: (line: string) => void) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  // ---------- internals ----------
  private async runSearch(req: SearchRequest): Promise<SearchResult> {
    await this.init();
    const multipv = req.multipv ?? 1;
    await this.applyOptions({ ...DEFAULT_OPTIONS, ...req.options, MultiPV: Math.max(multipv, Number(req.options?.MultiPV ?? 1)) });
    const pos = `position fen ${req.startFen}${req.moves.length ? ' moves ' + req.moves.join(' ') : ''}`;
    const limits = [
      req.depth ? `depth ${req.depth}` : '',
      req.movetime ? `movetime ${req.movetime}` : '',
      req.nodes ? `nodes ${req.nodes}` : '',
    ].filter(Boolean).join(' ') || 'depth 12';

    const lines = new Map<number, PvLine>();
    const off = this.onLineListener(line => {
      const info = parseInfo(line);
      if (!info) return;
      lines.set(info.multipv, info);
      req.onInfo?.(sorted(lines));
    });
    this.searching = true;
    try {
      const bestLine = await this.request([pos, `go ${limits}`], l => l.startsWith('bestmove'));
      return { bestmove: parseBestMove(bestLine) ?? null, lines: sorted(lines) };
    } finally {
      this.searching = false;
      off();
    }
  }

  private async applyOptions(opts: Record<string, string | number | boolean>) {
    const changed = Object.entries(opts).filter(([k, v]) => this.appliedOptions[k] !== v);
    if (!changed.length) return;
    for (const [k, v] of changed) { this.post(`setoption name ${k} value ${v}`); this.appliedOptions[k] = v; }
    await this.request(['isready'], l => l === 'readyok');
  }

  private post(cmd: string) { this.worker?.postMessage(cmd); }

  /** Registers the waiter BEFORE sending, since some engine builds answer synchronously. */
  private request(cmds: string[], test: (l: string) => boolean): Promise<string> {
    const p = new Promise<string>(resolve => this.waiters.push({ test, resolve }));
    for (const c of cmds) this.post(c);
    return p;
  }

  private onLine(line: string) {
    if (!line) return;
    for (const fn of this.listeners) fn(line);
    const i = this.waiters.findIndex(w => w.test(line));
    if (i >= 0) this.waiters.splice(i, 1)[0].resolve(line);
  }
}

function sorted(m: Map<number, PvLine>): PvLine[] {
  return [...m.values()].sort((a, b) => a.multipv - b.multipv);
}

/** Shared app-wide engine instance (created lazily). */
let shared: Engine | null = null;
export function getEngine(): Engine {
  if (!shared) shared = new Engine();
  return shared;
}

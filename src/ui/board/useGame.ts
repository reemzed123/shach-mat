/** React binding for a mutable GameSession: re-renders after each mutation. */
import { useCallback, useMemo, useReducer, useRef } from 'react';
import { GameSession, type SessionInit } from '../../core/chess/game';

export function useGame(init?: SessionInit) {
  const ref = useRef<GameSession | null>(null);
  if (!ref.current) ref.current = new GameSession(init);
  const [version, bump] = useReducer((x: number) => x + 1, 0);

  /** Runs a mutation on the session and re-renders. */
  const act = useCallback(<T,>(fn: (g: GameSession) => T): T => { const r = fn(ref.current!); bump(); return r; }, []);
  /** Replaces the session (load FEN / PGN). Throws on invalid input. */
  const replace = useCallback((g: GameSession) => { ref.current = g; bump(); }, []);

  const g = ref.current;
  // derived values are memoised per version so the board's effect deps stay stable
  const view = useMemo(() => ({
    fen: g.fen,
    turn: g.turn,
    dests: g.legalDests(),
    atEnd: g.atEnd,
    lastMove: g.lastMove ? [g.lastMove.from, g.lastMove.to] as [string, string] : undefined,
    result: g.result(),
    inCheck: g.inCheck,
    ply: g.ply,
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [version, g]);

  return { game: g, view, act, replace, version };
}

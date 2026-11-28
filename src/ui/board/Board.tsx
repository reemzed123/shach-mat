/**
 * Board – a thin React wrapper around Chessground (@lichess-org/chessground).
 *
 * The board is "dumb": it shows what it is given and reports what the user
 * tried to do. Legality is decided by the caller (GameSession) through `dests`.
 * Promotion is handled here with an accessible piece picker.
 */
import { useEffect, useRef, useState } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';
import './board.css';
import { PIECE_IMG } from './pieceImages';
import { PIECE_NAME_HE } from '../../core/chess/notation';

export type BoardColor = 'white' | 'black';
export type Promo = 'q' | 'r' | 'b' | 'n';

/** Visual marks on the board. Kept small and semantic so lessons can describe them in data. */
export interface BoardMarks {
  arrows?: { from: string; to: string; color?: 'green' | 'red' | 'blue' | 'yellow' }[];
  circles?: { square: string; color?: 'green' | 'red' | 'blue' | 'yellow' }[];
  /** Square highlight classes: 'threat' (red), 'target' (green), 'info' (blue), 'focus' (yellow). */
  squares?: { square: string; kind: 'threat' | 'target' | 'info' | 'focus' }[];
}

export interface BoardProps {
  fen: string;
  orientation?: BoardColor;
  turnColor: BoardColor;
  /** Which side the user may move. Omit (or 'none') for a view-only board. */
  movable?: BoardColor | 'both' | 'none';
  dests?: Map<string, string[]>;
  lastMove?: [string, string];
  check?: boolean;
  marks?: BoardMarks;
  coordinates?: boolean;
  theme?: string;
  isPromotion?: (from: string, to: string) => boolean;
  onMove?: (from: string, to: string, promotion?: Promo) => void;
  /** Accessible description of the position for screen readers. */
  label?: string;
}

function toShapes(marks: BoardMarks | undefined): DrawShape[] {
  if (!marks) return [];
  const shapes: DrawShape[] = [];
  for (const a of marks.arrows ?? []) shapes.push({ orig: a.from as Key, dest: a.to as Key, brush: a.color ?? 'green' });
  for (const c of marks.circles ?? []) shapes.push({ orig: c.square as Key, brush: c.color ?? 'green' });
  return shapes;
}

function toHighlights(marks: BoardMarks | undefined): Map<Key, string> {
  const m = new Map<Key, string>();
  for (const s of marks?.squares ?? []) m.set(s.square as Key, `hl-${s.kind}`);
  return m;
}

export function Board(props: BoardProps) {
  const el = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);

  const config = (p: BoardProps): Config => {
    const movable = p.movable ?? 'none';
    return {
      fen: p.fen,
      orientation: p.orientation ?? 'white',
      turnColor: p.turnColor,
      check: p.check ? p.turnColor : false,
      lastMove: p.lastMove as Key[] | undefined,
      coordinates: p.coordinates ?? true,
      viewOnly: false,
      highlight: { lastMove: true, check: true, custom: toHighlights(p.marks) },
      animation: { enabled: true, duration: 220 },
      movable: {
        free: false,
        color: movable === 'none' ? undefined : movable,
        dests: movable === 'none' ? new Map() : (p.dests as Map<Key, Key[]> | undefined) ?? new Map(),
        showDests: true,
      },
      premovable: { enabled: false },
      draggable: { enabled: movable !== 'none', showGhost: true },
      selectable: { enabled: movable !== 'none' },
      drawable: { enabled: true, visible: true, autoShapes: toShapes(p.marks) },
    };
  };

  // create once
  useEffect(() => {
    if (!el.current) return;
    const cg = Chessground(el.current, {
      ...config(latest.current),
      movable: {
        ...config(latest.current).movable,
        events: {
          after: (orig, dest) => {
            const p = latest.current;
            if (p.isPromotion?.(orig, dest)) setPromo({ from: orig, to: dest });
            else p.onMove?.(orig, dest);
          },
        },
      },
    });
    api.current = cg;
    return () => { cg.destroy(); api.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // sync on every relevant prop change
  useEffect(() => {
    const cfg = config(props);
    api.current?.set(cfg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fen, props.orientation, props.turnColor, props.movable, props.dests, props.lastMove?.join(), props.check, props.marks, props.coordinates]);

  const choosePromotion = (piece: Promo | null) => {
    const pending = promo;
    setPromo(null);
    if (!pending) return;
    if (piece) latest.current.onMove?.(pending.from, pending.to, piece);
    else api.current?.set({ fen: latest.current.fen, lastMove: latest.current.lastMove as Key[] | undefined }); // cancelled: undo visual move
  };

  const color = props.turnColor === 'white' ? 'w' : 'b';
  return (
    <div className={`board-wrap theme-${props.theme ?? 'classic'}`} dir="ltr" role="application" aria-label={props.label ?? 'לוח שחמט'}>
      <div ref={el} className="board" />
      {promo && (
        <div className="promo-overlay" dir="rtl" role="dialog" aria-label="בחר כלי לקידום">
          <div className="promo-box">
            <p className="promo-title">הרגלי הגיע לסוף הלוח! למה הוא יהפוך?</p>
            <div className="promo-choices">
              {(['q', 'r', 'b', 'n'] as Promo[]).map(p => (
                <button key={p} className="promo-btn" onClick={() => choosePromotion(p)} aria-label={PIECE_NAME_HE[p]}>
                  <img src={PIECE_IMG[color + p]} alt="" />
                  <span>{PIECE_NAME_HE[p]}</span>
                </button>
              ))}
            </div>
            <button className="btn btn-ghost" onClick={() => choosePromotion(null)}>ביטול</button>
          </div>
        </div>
      )}
    </div>
  );
}

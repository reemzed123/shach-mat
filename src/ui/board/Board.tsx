/**
 * Board – a thin React wrapper around Chessground (@lichess-org/chessground).
 *
 * The board is "dumb": it shows what it is given and reports what the user
 * tried to do. Legality is decided by the caller (GameSession) through `dests`.
 * Promotion is handled here with an accessible piece picker.
 *
 * Coordinates are drawn by us, OUTSIDE the playing area, in Hebrew letters (א–ח)
 * and digits (1–8). The playing area itself is always laid out LTR: a1 / א1 is at
 * White's bottom-left, as on a real board.
 */
import { useEffect, useRef, useState } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Key } from '@lichess-org/chessground/types';
import '@lichess-org/chessground/assets/chessground.base.css';
import './board.css';
import { PIECE_NAME_HE } from '../../core/chess/notation';
import { FILES_HE } from '../../core/chess/hebrew';
import { pieceUrl, usePieceSetCss, type PieceSetId } from './pieceSets';
import type { BoardMarks } from '../../core/chess/marks';
import { playSound } from '../../platform/sound';
import { useSettings } from '../../app/settings';

export type BoardColor = 'white' | 'black';
export type Promo = 'q' | 'r' | 'b' | 'n';
export type { BoardMarks, MarkColor } from '../../core/chess/marks';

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
  pieceSet?: PieceSetId;
  isPromotion?: (from: string, to: string) => boolean;
  onMove?: (from: string, to: string, promotion?: Promo) => void;
  /** Square click (for "click the square" tasks). Enables selection even on a view-only board. */
  onSquareClick?: (square: string) => void;
  /** Accessible description of the position for screen readers. */
  label?: string;
}

/** A golden star drawn in the 100×100 box of a square (mini-game targets). */
const STAR_SVG = '<path d="M50 14l10.6 21.5 23.7 3.4-17.1 16.7 4 23.6L50 68 28.8 79.2l4-23.6L15.7 38.9l23.7-3.4z" fill="#f5b301" stroke="#8a5a00" stroke-width="3" stroke-linejoin="round" opacity="0.95"/>';

function toShapes(marks: BoardMarks | undefined): DrawShape[] {
  if (!marks) return [];
  const shapes: DrawShape[] = [];
  for (const a of marks.arrows ?? []) shapes.push({ orig: a.from as Key, dest: a.to as Key, brush: a.color ?? 'green' });
  for (const c of marks.circles ?? []) shapes.push({ orig: c.square as Key, brush: c.color ?? 'green' });
  for (const sq of marks.stars ?? []) shapes.push({ orig: sq as Key, customSvg: { html: STAR_SVG } });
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
  const pieceSet = props.pieceSet ?? 'celtic';
  const soundOn = useSettings(s => s.sound);
  const prevFen = useRef(props.fen);
  // a sound when a move appears on the board (not on first render or when the board is reset)
  useEffect(() => {
    const before = prevFen.current;
    prevFen.current = props.fen;
    if (!soundOn || !props.lastMove || before === props.fen) return;
    const count = (f: string) => f.split(' ')[0].replace(/[^a-zA-Z]/g, '').length;
    playSound(props.check ? 'check' : count(props.fen) < count(before) ? 'capture' : 'move');
  }, [props.fen]); // eslint-disable-line react-hooks/exhaustive-deps
  usePieceSetCss(pieceSet);

  const config = (p: BoardProps): Config => {
    const movable = p.movable ?? 'none';
    return {
      fen: p.fen,
      orientation: p.orientation ?? 'white',
      turnColor: p.turnColor,
      check: p.check ? p.turnColor : false,
      lastMove: p.lastMove as Key[] | undefined,
      coordinates: false, // drawn by us, outside the board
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
      selectable: { enabled: movable !== 'none' || !!p.onSquareClick },
      drawable: { enabled: true, visible: true, autoShapes: toShapes(p.marks) },
    };
  };

  // create once
  useEffect(() => {
    if (!el.current) return;
    const initial = config(latest.current);
    const cg = Chessground(el.current, {
      ...initial,
      events: { select: key => latest.current.onSquareClick?.(key) },
      movable: {
        ...initial.movable,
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
    api.current?.set(config(props));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fen, props.orientation, props.turnColor, props.movable, props.dests, props.lastMove?.join(), props.check, props.marks]);

  const choosePromotion = (piece: Promo | null) => {
    const pending = promo;
    setPromo(null);
    if (!pending) return;
    if (piece) latest.current.onMove?.(pending.from, pending.to, piece);
    else api.current?.set({ fen: latest.current.fen, lastMove: latest.current.lastMove as Key[] | undefined }); // cancelled: undo visual move
  };

  const flipped = props.orientation === 'black';
  const files = flipped ? [...FILES_HE].reverse() : FILES_HE;
  const ranks = flipped ? ['1', '2', '3', '4', '5', '6', '7', '8'] : ['8', '7', '6', '5', '4', '3', '2', '1'];
  const showCoords = props.coordinates ?? true;
  const color = props.turnColor === 'white' ? 'w' : 'b';

  const fileRow = (pos: 'top' | 'bottom') => (
    <div className={`coords-files ${pos}`} aria-hidden="true">{files.map(f => <span key={f}>{f}</span>)}</div>
  );
  const rankCol = (pos: 'left' | 'right') => (
    <div className={`coords-ranks ${pos}`} aria-hidden="true">{ranks.map(r => <span key={r}>{r}</span>)}</div>
  );

  return (
    <div className={`board-frame theme-${props.theme ?? 'classic'}${showCoords ? ' with-coords' : ''}`} dir="ltr">
      {showCoords && fileRow('top')}
      {showCoords && rankCol('left')}
      <div className={`board-wrap pieces-${pieceSet}`} role="application" aria-label={props.label ?? "לוח שחמט"} data-fen={props.fen}>
        <div ref={el} className="board" />
        {promo && (
          <div className="promo-overlay" dir="rtl" role="dialog" aria-label="בחר כלי לקידום">
            <div className="promo-box">
              <p className="promo-title">הרגלי הגיע לסוף הלוח! למה הוא יהפוך?</p>
              <div className="promo-choices">
                {(['q', 'r', 'b', 'n'] as Promo[]).map(p => (
                  <button key={p} className="promo-btn" onClick={() => choosePromotion(p)} aria-label={PIECE_NAME_HE[p]}>
                    <img src={pieceUrl(pieceSet, color, p)} alt="" />
                    <span>{PIECE_NAME_HE[p]}</span>
                  </button>
                ))}
              </div>
              <button className="btn btn-ghost" onClick={() => choosePromotion(null)}>ביטול</button>
            </div>
          </div>
        )}
      </div>
      {showCoords && rankCol('right')}
      {showCoords && fileRow('bottom')}
    </div>
  );
}

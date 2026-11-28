/**
 * Move list in figurine notation. Layout is RTL (move number on the right),
 * while each move is an isolated LTR run so "Nxe5+" never gets reordered.
 */
import { useEffect, useRef } from 'react';
import type { Move } from 'chess.js';
import { moveRows, tokenizeSan } from '../../core/chess/notation';
import type { Color } from '../../core/chess/game';
import { PieceIcon } from './PieceIcon';

export function SanView({ san, color }: { san: string; color: Color }) {
  return (
    <bdi dir="ltr" className="san">
      {tokenizeSan(san).map((t, i) => (
        <span key={i}>{t.piece && <PieceIcon piece={t.piece} color={color} />}{t.text}</span>
      ))}
    </bdi>
  );
}

interface Props {
  moves: readonly Move[];
  startFen: string;
  current: number;
  onSelect: (ply: number) => void;
}

export function MoveList({ moves, startFen, current, onSelect }: Props) {
  const parts = startFen.split(' ');
  const rows = moveRows(moves, parts[1] as Color, Number(parts[5]) || 1);
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'nearest' }); }, [current]);

  if (!moves.length) return <p className="muted move-list-empty">עדיין לא בוצעו מהלכים.</p>;

  const cell = (c: { m: Move; ply: number } | undefined, color: Color) =>
    c ? (
      <button
        ref={c.ply === current ? activeRef : undefined}
        className={`move-cell${c.ply === current ? ' active' : ''}`}
        onClick={() => onSelect(c.ply)}
        aria-current={c.ply === current ? 'step' : undefined}
        aria-label={`מהלך ${c.ply}`}
      >
        <SanView san={c.m.san} color={color} />
      </button>
    ) : <span className="move-cell empty">{color === 'w' ? '…' : ''}</span>;

  return (
    <ol className="move-list" aria-label="רשימת מהלכים">
      {rows.map(r => (
        <li key={r.no} className="move-row">
          <span className="move-no">{r.no}.</span>
          {cell(r.white, 'w')}
          {cell(r.black, 'b')}
        </li>
      ))}
    </ol>
  );
}

/**
 * Piece sets. SVGs live in public/pieces/<set>/{w,b}{K,Q,R,B,N,P}.svg (precached for offline use).
 * Only sets whose licence is compatible with GPL-3.0 are included (see THIRD_PARTY_LICENSES.md).
 */
import { useEffect } from 'react';
import type { PieceSymbol } from 'chess.js';

export type PieceSetId = 'celtic' | 'merida' | 'fantasy' | 'papercut' | 'cburnett';

export const PIECE_SETS: { id: PieceSetId; name: string; credit: string; license: string }[] = [
  { id: 'celtic', name: 'קלטי', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'merida', name: 'מרידה', credit: 'Armando Hernandez Marroquin', license: 'GPL-2.0-or-later' },
  { id: 'fantasy', name: 'פנטזיה', credit: 'Maurizio Monge', license: 'MIT' },
  { id: 'papercut', name: 'גזירת נייר', credit: 'Nikolay Anzarov', license: 'CC BY 4.0' },
  { id: 'cburnett', name: 'קלאסי פשוט', credit: 'Colin M.L. Burnett', license: 'GPL-2.0-or-later' },
];

const ROLE: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function pieceUrl(set: PieceSetId, color: 'w' | 'b', piece: PieceSymbol): string {
  return `${import.meta.env.BASE_URL}pieces/${set}/${color}${piece.toUpperCase()}.svg`;
}

/** CSS that tells Chessground which images to draw, scoped to a set class on the board wrapper. */
function cssFor(set: PieceSetId): string {
  let css = '';
  for (const color of ['w', 'b'] as const) for (const p of Object.keys(ROLE) as PieceSymbol[]) {
    css += `.pieces-${set} .cg-wrap piece.${ROLE[p]}.${color === 'w' ? 'white' : 'black'}{background-image:url('${pieceUrl(set, color, p)}')}\n`;
  }
  return css;
}

const injected = new Set<PieceSetId>();
/** Injects the CSS of a set once (idempotent). */
export function usePieceSetCss(set: PieceSetId) {
  useEffect(() => {
    if (injected.has(set)) return;
    injected.add(set);
    const el = document.createElement('style');
    el.dataset.pieceSet = set;
    el.textContent = cssFor(set);
    document.head.appendChild(el);
  }, [set]);
}

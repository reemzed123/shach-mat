/** Hebrew names and texts for pieces, colours and game results. Move display lives in hebrew.ts. */
import type { PieceSymbol } from 'chess.js';
import type { Color, GameResult } from './game';

export const PIECE_NAME_HE: Record<PieceSymbol, string> = {
  k: 'מלך', q: 'מלכה', r: 'צריח', b: 'רץ', n: 'פרש', p: 'רגלי',
};

export const COLOR_NAME_HE: Record<Color, string> = { w: 'לבן', b: 'שחור' };

export function resultText(r: GameResult): string {
  switch (r.kind) {
    case 'ongoing': return '';
    case 'checkmate': return `שחמט! ${COLOR_NAME_HE[r.winner]} ניצח.`;
    case 'stalemate': return 'פט – לשחקן שבתורו אין מהלך חוקי, והמלך שלו אינו בשח. התוצאה: תיקו.';
    case 'draw':
      switch (r.reason) {
        case 'threefold': return 'תיקו – אותה עמדה חזרה שלוש פעמים.';
        case 'fifty-moves': return 'תיקו – 50 מהלכים ללא אכילה וללא מהלך רגלי.';
        case 'insufficient-material': return 'תיקו – לאף צד לא נשאר מספיק כוח כדי לתת מט.';
      }
  }
}

/** Pairs plies into rows: [{no, white, black}] taking a start-side into account. */
export function moveRows<T>(moves: readonly T[], firstTurn: Color, firstMoveNumber: number) {
  const rows: { no: number; white?: { m: T; ply: number }; black?: { m: T; ply: number } }[] = [];
  let ply = 0;
  let no = firstMoveNumber;
  if (firstTurn === 'b' && moves.length) {
    rows.push({ no, black: { m: moves[0], ply: 1 } });
    ply = 1; no++;
  }
  for (; ply < moves.length; ply += 2, no++) {
    rows.push({
      no,
      white: { m: moves[ply], ply: ply + 1 },
      black: moves[ply + 1] !== undefined ? { m: moves[ply + 1], ply: ply + 2 } : undefined,
    });
  }
  return rows;
}

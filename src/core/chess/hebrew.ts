/**
 * Hebrew presentation of chess coordinates: files a–h are shown as א–ח
 * (a = א on White's left, exactly where 'a' is). Internally everything stays in
 * standard algebraic notation (chess.js, FEN, PGN, engine); only display changes.
 */
import type { PieceSymbol } from 'chess.js';

export const FILES_HE = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח'] as const;
export const FILES_EN = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export const fileHe = (file: string) => FILES_HE[file.charCodeAt(0) - 97] ?? file;

/** "e4" → "ה4" */
export function squareHe(sq: string): string {
  return /^[a-h][1-8]$/.test(sq) ? fileHe(sq[0]) + sq[1] : sq;
}

export type HeToken = { kind: 'piece'; piece: PieceSymbol } | { kind: 'text'; text: string };

/**
 * Converts SAN to Hebrew display tokens. Pieces become icons, files become Hebrew letters,
 * captures use "×", castling uses digits (0-0, 0-0-0) which read the same in both directions.
 *   Nxe5+  → [♘] "×ה5+"      exd5 → "ה×ד5"      e8=Q# → "ה8=" [♕] "#"
 */
export function sanToHebrew(san: string): HeToken[] {
  if (/^O-O(-O)?/.test(san)) return [{ kind: 'text', text: san.replace(/O/g, '0') }];
  const tokens: HeToken[] = [];
  let buf = '';
  const flush = () => { if (buf) { tokens.push({ kind: 'text', text: buf }); buf = ''; } };
  for (const ch of san) {
    if (/[KQRBN]/.test(ch)) { flush(); tokens.push({ kind: 'piece', piece: ch.toLowerCase() as PieceSymbol }); }
    else if (/[a-h]/.test(ch)) buf += fileHe(ch);
    else if (ch === 'x') buf += '×';
    else buf += ch;
  }
  flush();
  return tokens;
}

/** Plain-text Hebrew SAN with Hebrew piece initials – used for speech/ARIA, where icons cannot be read. */
const PIECE_WORD: Record<string, string> = { K: 'מלך', Q: 'מלכה', R: 'צריח', B: 'רץ', N: 'פרש' };
export function sanToSpeech(san: string): string {
  if (san.startsWith('O-O-O')) return 'הצרחה ארוכה';
  if (san.startsWith('O-O')) return 'הצרחה קצרה';
  const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h][1-8])(=([QRBN]))?([+#])?$/.exec(san);
  if (!m) return san;
  const [, piece, , , cap, to, , promo, chk] = m;
  let s = piece ? PIECE_WORD[piece] : 'רגלי';
  s += cap ? (piece === 'Q' ? ' אוכלת ב־' : ' אוכל ב־') : ' ל־';
  s += squareHe(to);
  if (promo) s += `, הופך ל${PIECE_WORD[promo]}`;
  if (chk === '+') s += ', שח';
  if (chk === '#') s += ', שחמט';
  return s;
}

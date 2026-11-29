/**
 * Parses a typed move. Accepted forms (Hebrew or Latin files):
 *   "ה2ה4" / "e2e4"  – from-square and to-square
 *   "ה4" / "e4"      – destination only, when exactly one legal move goes there
 *   "Nf3", "exd5", "O-O", "0-0", "e8=Q" – standard SAN
 */
import type { Chess, Move } from 'chess.js';

const HE = 'אבגדהוזח';
const normalize = (s: string) => s.trim()
  .replace(/[‎‏‪-‮]/g, '')
  .replace(/[אבגדהוזח]/g, ch => String.fromCharCode(97 + HE.indexOf(ch)))
  .replace(/[×:]/g, 'x').replace(/0/g, 'O').replace(/[\s-]+(?=[a-h])/g, '');

export type ParseResult = { ok: true; move: Move } | { ok: false; reason: 'empty' | 'illegal' | 'ambiguous'; options?: Move[] };

export function parseTypedMove(chess: Chess, input: string): ParseResult {
  const raw = normalize(input);
  if (!raw) return { ok: false, reason: 'empty' };
  const legal = chess.moves({ verbose: true });
  const strip = (s: string) => s.replace(/[+#!?]/g, '');
  // SAN (case-sensitive for pieces), also tolerate a missing "=" in promotions
  const bySan = legal.filter(m => strip(m.san) === strip(raw) || strip(m.san).replace('=', '') === strip(raw));
  if (bySan.length === 1) return { ok: true, move: bySan[0] };
  const low = raw.toLowerCase();
  // from-to, optional promotion letter
  const ft = /^([a-h][1-8])x?([a-h][1-8])=?([qrbn])?$/.exec(low);
  if (ft) {
    const cands = legal.filter(m => m.from === ft[1] && m.to === ft[2] && (!m.promotion || m.promotion === (ft[3] ?? 'q')));
    if (cands.length === 1) return { ok: true, move: cands[0] };
  }
  // destination only
  const dest = /^([a-h][1-8])$/.exec(low);
  if (dest) {
    const cands = legal.filter(m => m.to === dest[1] && (!m.promotion || m.promotion === 'q'));
    if (cands.length === 1) return { ok: true, move: cands[0] };
    if (cands.length > 1) return { ok: false, reason: 'ambiguous', options: cands };
  }
  return { ok: false, reason: 'illegal' };
}

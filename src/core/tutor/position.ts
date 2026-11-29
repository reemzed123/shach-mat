/**
 * "What is going on in the position?" – facts → Hebrew, by level band.
 * Inputs are computed facts (engine score, material, hanging pieces, opponent threat);
 * the recommended plan uses only verifiable facts (undeveloped pieces, castling) and
 * the engine's main line.
 */
import { Chess, type Color } from 'chess.js';
import type { BoardMarks } from '../chess/marks';
import type { LevelId } from '../engine/strength';
import { winPercent, type PvLine } from '../engine/uci';
import { band } from '../lessons/runner';
import { material, pieceSafety } from '../analysis/safety';
import { canStillCastle, uciMove, undevelopedMinors } from '../analysis/facts';
import { PIECE_NAME_HE } from '../chess/notation';
import type { Threat } from './review';
import { the } from './explain';

const mv = (c: Color, san: string) => `{${c}:${san}}`;

export function threatText(t: Threat, opponent: Color, level: LevelId): { text: string; marks: BoardMarks } {
  const b = band(level);
  const marks: BoardMarks = { arrows: [{ from: t.uci.slice(0, 2), to: t.uci.slice(2, 4), color: 'red' }], squares: [] };
  let text: string;
  switch (t.kind) {
    case 'mate':
      text = t.mateIn === 1
        ? (b === 'k' ? `היריב מאיים לתת לך **מט**: ${mv(opponent, t.move)}! חייבים לעצור את זה.` : `איום מט: ${mv(opponent, t.move)}.`)
        : `היריב מאיים במט בעוד ${t.mateIn} מהלכים, שמתחיל ב-${mv(opponent, t.move)}.`;
      break;
    case 'capture':
      marks.squares!.push({ square: t.targetSquare!, kind: 'threat' });
      text = b === 'k'
        ? `היריב מאיים לאכול את ${the(t.target!)} שלך ב-{${t.targetSquare}}: ${mv(opponent, t.move)}.`
        : `האיום: ${mv(opponent, t.move)}, שזוכה ב${PIECE_NAME_HE[t.target!]}.`;
      break;
    case 'fork':
      for (const s of t.forkTargets ?? []) marks.squares!.push({ square: s, kind: 'threat' });
      text = b === 'k'
        ? `היריב מאיים במזלג: ${mv(opponent, t.move)} יתקוף שני כלים שלך בבת אחת.`
        : `איום מזלג: ${mv(opponent, t.move)} תוקף את ${(t.forkTargets ?? []).map(s => `{${s}}`).join(' ואת ')}.`;
      break;
    default:
      text = b === 'k' ? `היריב מתכנן את ${mv(opponent, t.move)}. כדאי לבדוק מה זה עושה.` : `האיום העיקרי של היריב: ${mv(opponent, t.move)}.`;
  }
  return { text, marks };
}

export interface PositionInput {
  startFen: string;
  moves: string[];
  me: Color;
  lines: PvLine[];        // engine analysis of the current position
  threat: Threat | null;  // opponent threat (relevant when it is my turn)
  level: LevelId;
}

export function describePosition(p: PositionInput): { lines: string[]; marks: BoardMarks } {
  const b = band(p.level);
  const chess = new Chess(p.startFen);
  for (const u of p.moves) uciMove(chess, u);
  const them: Color = p.me === 'w' ? 'b' : 'w';
  const out: string[] = [];
  const marks: BoardMarks = { arrows: [], squares: [] };

  if (chess.inCheck()) out.push(chess.turn() === p.me ? '**המלך שלך בשח!** חייבים להציל אותו לפני כל דבר אחר.' : 'המלך של היריב בשח.');

  const best = p.lines[0];
  if (best) {
    const wpMover = winPercent(best.score);
    const wpMe = chess.turn() === p.me ? wpMover : 100 - wpMover;
    out.push(evalWords(wpMe, b));
  }
  const diff = (p.me === 'w' ? 1 : -1) * material(chess).diff;
  if (diff !== 0) out.push(diff > 0 ? `בספירת כלים יש לך יותר: בערך ${diff} ${diff === 1 ? 'נקודה' : 'נקודות'}.` : `בספירת כלים ליריב יש יותר: בערך ${-diff} ${diff === -1 ? 'נקודה' : 'נקודות'}.`);
  else if (b !== 'a') out.push('בספירת כלים המצב שווה.');

  if (p.threat && chess.turn() === p.me) {
    const t = threatText(p.threat, them, p.level);
    out.push(t.text);
    marks.arrows!.push(...(t.marks.arrows ?? []));
    marks.squares!.push(...(t.marks.squares ?? []));
  } else if (chess.turn() === p.me) {
    out.push(b === 'k' ? 'כרגע היריב לא מאיים על שום דבר חשוב.' : 'אין איום מיידי של היריב.');
  }

  for (const s of pieceSafety(chess, them).filter(x => x.hanging).slice(0, 2)) {
    out.push(`${the(s.piece)} של היריב ב-{${s.square}} מותקף ואינו מוגן מספיק. כדאי לבדוק אם אפשר לאכול ${s.piece === 'q' ? 'אותה' : 'אותו'} בבטחה.`);
    marks.squares!.push({ square: s.square, kind: 'target' });
  }

  // recommended plan – only facts, then the engine's line
  const plan: string[] = [];
  const fullmove = Number(chess.fen().split(' ')[5]) || 1;
  const und = undevelopedMinors(chess, p.me);
  if (fullmove <= 14 && und.length >= 2) plan.push(b === 'k' ? `להוציא את הכלים שעוד לא זזו (${und.map(s => `{${s}}`).join(', ')}).` : `לסיים את הפיתוח: ${und.length} כלים קטנים עדיין במקומם.`);
  const castledOrMoved = !canStillCastle(chess, p.me);
  if (fullmove <= 20 && !castledOrMoved) plan.push(b === 'k' ? 'להצריח, כדי שהמלך יהיה בטוח.' : 'להצריח ולהבטיח את המלך.');
  if (b !== 'k' && best?.pv.length && chess.turn() === p.me) {
    const c = new Chess(chess.fen());
    const sans: string[] = [];
    for (const u of best.pv.slice(0, 3)) { const m = uciMove(c, u); if (!m) break; sans.push(mv(m.color, m.san)); }
    plan.push(`ההמשך שהמנוע ממליץ עליו: ${sans.join(' ')}.`);
  }
  if (plan.length) out.push((b === 'k' ? '**מה כדאי לעשות?** ' : '**תוכנית מומלצת:** ') + plan.join(' '));
  return { lines: out, marks };
}

function evalWords(wpMe: number, b: 'k' | 'm' | 'a'): string {
  const kid = b === 'k';
  if (wpMe >= 90) return kid ? 'אתה מנצח! המשך כך ותיזהר מטעויות.' : 'יש לך יתרון גדול, כנראה מנצח.';
  if (wpMe >= 65) return kid ? 'המצב שלך טוב יותר.' : 'יש לך יתרון ברור.';
  if (wpMe >= 55) return kid ? 'המצב שלך קצת יותר טוב.' : 'יש לך יתרון קטן.';
  if (wpMe > 45) return 'העמדה שקולה: לאף צד אין יתרון של ממש.';
  if (wpMe > 35) return kid ? 'ליריב קצת יותר טוב. אפשר להילחם!' : 'ליריב יתרון קטן.';
  if (wpMe > 10) return kid ? 'ליריב יותר טוב. חפש איך להגן ולהחזיר כלים.' : 'ליריב יתרון ברור.';
  return kid ? 'ליריב יתרון גדול. נסה להגן ככל האפשר ולחפש הזדמנויות.' : 'ליריב יתרון גדול.';
}

/**
 * Turns a MoveReview into Hebrew explanations adapted to the learner's level band.
 * Rule: every sentence verbalises a finding from classify.ts. Where the cause is not
 * certain (positional facts), the text says "possible reason"; where nothing concrete was
 * found, it says so plainly and shows the engine's line instead of inventing a reason.
 *
 * Moves and squares use the content markup ({e4}, {w:Nf3}) rendered by RichText.
 */
import type { Color, PieceSymbol } from 'chess.js';
import type { BoardMarks } from '../chess/marks';
import type { LevelId } from '../engine/strength';
import { band } from '../lessons/runner';
import type { Finding, MoveReview, PositionalFact, Quality } from './classify';
import { PIECE_NAME_HE } from '../chess/notation';

export interface Explanation {
  headline: string;
  tone: 'great' | 'good' | 'neutral' | 'warn' | 'bad';
  lines: string[];
  marks: BoardMarks;
}

const FEM: Partial<Record<PieceSymbol, boolean>> = { q: true };
/** "הפרש" / "המלכה" */
export const the = (p: PieceSymbol) => 'ה' + PIECE_NAME_HE[p];
/** gendered word: masculine / feminine by piece */
const g = (p: PieceSymbol, m: string, f: string) => (FEM[p] ? f : m);
const mv = (color: Color, san: string) => `{${color}:${san}}`;
const line = (startColor: Color, sans: string[]) => {
  let c = startColor;
  return sans.map(s => { const t = mv(c, s); c = c === 'w' ? 'b' : 'w'; return t; }).join(' ');
};
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

const HEADLINE: Record<Quality, { k: string; m: string; tone: Explanation['tone'] }> = {
  best: { k: 'מהלך מצוין! זה בדיוק המהלך הכי טוב.', m: 'המהלך הטוב ביותר', tone: 'great' },
  excellent: { k: 'מהלך מצוין!', m: 'מהלך מצוין', tone: 'great' },
  good: { k: 'מהלך טוב.', m: 'מהלך טוב', tone: 'good' },
  inaccuracy: { k: 'מהלך לא מדויק.', m: 'אי-דיוק', tone: 'neutral' },
  mistake: { k: 'אופס, זו טעות.', m: 'טעות', tone: 'warn' },
  blunder: { k: 'אוי! זו טעות גדולה.', m: 'טעות חמורה', tone: 'bad' },
};

export function explainReview(r: MoveReview, level: LevelId): Explanation {
  const b = band(level);
  const h = HEADLINE[r.quality];
  const lines: string[] = [];
  const marks: BoardMarks = { arrows: [], squares: [] };
  const me = r.color, them = other(me);

  for (const f of r.findings) {
    const t = sentence(f, r, b, me, them, marks);
    if (t) lines.push(t);
  }

  const mistake = r.quality === 'inaccuracy' || r.quality === 'mistake' || r.quality === 'blunder';
  if (mistake && r.best && r.best.uci !== r.uci) {
    const already = r.findings.some(f => f.kind === 'missed-mate' || f.kind === 'missed-material' || (f.kind === 'positional'));
    if (!already) lines.push(b === 'k' ? `מהלך טוב יותר היה ${mv(me, r.best.san)}.` : `עדיף היה ${mv(me, r.best.san)}.`);
    marks.arrows!.push({ from: r.best.uci.slice(0, 2), to: r.best.uci.slice(2, 4), color: 'green' });
  }
  if (!mistake && r.quality !== 'best' && r.best && r.best.uci !== r.uci && b === 'a') {
    lines.push(`מדויק עוד יותר: ${mv(me, r.best.san)}.`);
  }
  // the opponent's best continuation tells the whole story (e.g. a pawn grab that ends in mate)
  const tactical = r.findings.some(f => ['hanging', 'allows-fork', 'allows-discovered', 'allows-mate', 'loses-material'].includes(f.kind));
  if ((r.quality === 'mistake' || r.quality === 'blunder') && tactical && b !== 'k' && r.reply && r.reply.line.length >= 3
    && !r.findings.some(f => f.kind === 'allows-mate' || f.kind === 'loses-material')) {
    lines.push(`ההמשך הצפוי: ${line(them, r.reply.line.slice(0, 5))}.`);
  }
  if (b === 'a' && mistake) lines.push(`סיכויי הניצחון שלך לפי המנוע: ${Math.round(r.wpBefore)}% ← ${Math.round(r.wpAfter)}%.`);
  if (!lines.length && !mistake) lines.push(b === 'k' ? 'המשך כך!' : 'מהלך שמתאים לעמדה.');

  return { headline: b === 'k' ? h.k : h.m, tone: h.tone, lines, marks };
}

function sentence(f: Finding, r: MoveReview, b: 'k' | 'm' | 'a', me: Color, them: Color, marks: BoardMarks): string | null {
  const reply = r.reply;
  switch (f.kind) {
    case 'allows-mate':
      if (reply) marks.arrows!.push({ from: reply.uci.slice(0, 2), to: reply.uci.slice(2, 4), color: 'red' });
      return f.mateIn === 1
        ? (b === 'k' ? `אחרי המהלך הזה היריב יכול לתת לך **מט** מיד: ${mv(them, f.line[0])}.` : `המהלך מאפשר מט במהלך אחד: ${mv(them, f.line[0])}.`)
        : (b === 'k' ? `אחרי המהלך הזה היריב יכול לתת לך **מט** בעוד ${f.mateIn} מהלכים.` : `המהלך מאפשר מט ב-${f.mateIn}: ${line(them, f.line)}.`);

    case 'hanging': {
      marks.squares!.push({ square: f.square, kind: 'threat' });
      if (reply) marks.arrows!.push({ from: reply.uci.slice(0, 2), to: reply.uci.slice(2, 4), color: 'red' });
      const p = f.piece, cap = mv(them, f.capture);
      switch (f.cause) {
        case 'moved-piece':
          return b === 'k'
            ? `${the(p)} ${g(p, 'שהזזת', 'שהזזת')} ל-{${f.square}} ${g(p, 'לא שמור', 'לא שמורה')}, והיריב יכול לאכול ${g(p, 'אותו', 'אותה')}: ${cap}.`
            : `${the(p)} עבר${g(p, '', 'ה')} ל-{${f.square}}, משבצת שבה ${g(p, 'הוא', 'היא')} לא ${g(p, 'מוגן', 'מוגנת')} מספיק. ${cap} זוכה בחומר.`;
        case 'removed-defender':
          return b === 'k'
            ? `הכלי שהזזת שמר על ${the(p)} ב-{${f.square}}. עכשיו אף אחד לא שומר ${g(p, 'עליו', 'עליה')}, והיריב אוכל: ${cap}.`
            : `המהלך הוריד את ההגנה מ${the(p)} ב-{${f.square}} (הכלי שזז מ-{${f.defenderFrom}} שמר ${g(p, 'עליו', 'עליה')}). ${cap}.`;
        case 'ignored-threat':
          return b === 'k'
            ? `${the(p)} שלך ב-{${f.square}} ${g(p, 'היה מותקף', 'הייתה מותקפת')} עוד לפני המהלך, ולא ${g(p, 'הצלת אותו', 'הצלת אותה')}. היריב אוכל: ${cap}.`
            : `התעלמת מהאיום: ${the(p)} ב-{${f.square}} ${g(p, 'היה מותקף', 'הייתה מותקפת')} כבר קודם. ${cap}.`;
        default:
          return `${the(p)} ב-{${f.square}} ${g(p, 'נשאר', 'נשארה')} בלי הגנה מספקת: ${cap}.`;
      }
    }

    case 'allows-fork':
      marks.arrows!.push(...f.targets.map(t => ({ from: f.square, to: t, color: 'red' as const })));
      return b === 'k'
        ? `היריב יכול לשחק ${mv(them, f.reply)}: ${the(f.forker)} יתקוף ${f.targets.length === 2 ? 'שני כלים' : `${f.targets.length} כלים`} שלך בבת אחת. זה **מזלג**!`
        : `המהלך מאפשר מזלג: ${mv(them, f.reply)} תוקף את ${f.targets.map(t => `{${t}}`).join(' ואת ')}.`;

    case 'allows-discovered':
      marks.arrows!.push({ from: f.revealer, to: f.target, color: 'red' });
      return b === 'k'
        ? `היריב יכול לשחק ${mv(them, f.reply)}: כלי אחד זז, והכלי שמאחוריו תוקף את ${the(f.targetPiece)} שלך. זה **גילוי התקפה**!`
        : `המהלך מאפשר גילוי התקפה: אחרי ${mv(them, f.reply)} הכלי ב-{${f.revealer}} תוקף את {${f.target}}.`;

    case 'loses-material':
      return b === 'k'
        ? `אחרי המהלך הזה היריב יכול לזכות בכלי. ההמשך: ${line(them, f.line.slice(0, 2))}.`
        : `המהלך מפסיד חומר (כ-${f.amount} ${f.amount === 1 ? 'נקודה' : 'נקודות'}). ההמשך הצפוי: ${line(them, f.line)}.`;

    case 'missed-mate':
      return f.mateIn === 1
        ? (b === 'k' ? `פספסת **מט**! ${mv(me, f.move)} היה מנצח מיד.` : `הוחמץ מט במהלך אחד: ${mv(me, f.move)}.`)
        : `הוחמץ מט ב-${f.mateIn}, שמתחיל ב-${mv(me, f.move)}.`;

    case 'missed-material':
      if (f.targetSquare) marks.squares!.push({ square: f.targetSquare, kind: 'target' });
      return f.target && f.target !== 'p'
        ? (b === 'k' ? `פספסת הזדמנות: עם ${mv(me, f.move)} היה אפשר לזכות ב${PIECE_NAME_HE[f.target]}.` : `הוחמצה הזדמנות: ${mv(me, f.move)} זוכה ב${PIECE_NAME_HE[f.target]}.`)
        : `הוחמצה הזדמנות לזכות בחומר: ${mv(me, f.move)}.`;

    case 'gave-up-advantage':
      return b === 'k'
        ? 'היה לך מצב טוב מאוד, והמהלך הזה ויתר על חלק גדול ממנו.'
        : `ויתור על יתרון: העמדה הייתה ${f.fromWp >= 85 ? 'מנצחת' : 'טובה מאוד'} עבורך, ועכשיו היא ${f.toWp >= 45 ? 'קרובה לשקולה' : 'טובה יותר ליריב'}.`;

    case 'positional':
      return positional(f.facts, r, b, me);

    // ---- good
    case 'mate': return 'שחמט! ניצחת.';
    case 'check': return r.quality === 'mistake' || r.quality === 'blunder' ? 'נכון שזה שח, אבל השח לא עוזר כאן.' : 'שח!';
    case 'wins-material':
      return f.piece && f.piece !== 'p' ? `זכית ב${PIECE_NAME_HE[f.piece]}!` : 'זכית בחומר.';
    case 'creates-threat':
      marks.squares!.push({ square: f.targetSquare, kind: 'focus' });
      return f.mate
        ? (b === 'k' ? `המהלך מכין איום: אם היריב לא ייזהר, ${mv(me, f.threat)} יהיה **מט**!` : `המהלך יוצר איום מט: ${mv(me, f.threat)}.`)
        : (b === 'k' ? `המהלך מכין איום: עכשיו אתה מאיים לאכול את ${the(f.target)} ב-{${f.targetSquare}}.` : `מהלך מכין: הוא יוצר איום ${mv(me, f.threat)}, והיריב חייב להגיב.`);
    case 'saves-piece': return `הצלת את ${the(f.piece)} ${g(f.piece, 'שהיה', 'שהייתה')} בסכנה.`;
    case 'develops': return b === 'k' ? `${the(f.piece)} יוצא לקרב. כל הכבוד על פיתוח הכלים!` : `פיתוח: ${the(f.piece)} נכנס למשחק.`;
    case 'castles': return b === 'k' ? 'הצרחת! המלך בטוח יותר, והצריח מצטרף למשחק.' : 'הצרחה: בטיחות המלך וחיבור הצריחים.';
    case 'center': return b === 'k' ? 'רגלי למרכז הלוח. כך שולטים במשבצות החשובות!' : 'רגלי מרכזי: שליטה במרכז.';
  }
}

function positional(facts: PositionalFact[], r: MoveReview, b: 'k' | 'm' | 'a', me: Color): string {
  const best = r.best ? mv(me, r.best.san) : '';
  const reasons = facts.filter(f => f.fact !== 'unclear').map(f => {
    switch (f.fact) {
      case 'doubled-pawns': return `המהלך יצר **רגלים כפולים** בטור ${fileHe(f.file)}: שני רגלים באותו טור לא יכולים לשמור זה על זה.`;
      case 'isolated-pawn': return `הרגלי ב-{${f.square}} נשאר **מבודד**: אין לידו רגלים שיכולים לשמור עליו.`;
      case 'lost-castling': return 'איבדת את האפשרות להצריח, והמלך נשאר במרכז, שם הוא פחות בטוח.';
      case 'king-shelter': return `הרגלי שזז מ-{${f.square}} שמר על המלך. עכשיו יש פרצה ליד המלך.`;
      case 'rim-knight': return `פרש בקצה הלוח ({${f.square}}) מגיע לפחות משבצות מאשר במרכז.`;
      case 'early-queen': return 'המלכה יצאה מוקדם, לפני הכלים הקטנים. היריב יוכל לתקוף אותה ולהתפתח תוך כדי.';
      case 'same-piece-twice': return `הזזת את אותו כלי פעמיים בפתיחה, בזמן ש-${f.undeveloped} כלים קטנים עדיין לא יצאו.`;
      default: return '';
    }
  }).filter(Boolean);
  if (reasons.length) {
    return (b === 'k' ? `מהלך טוב יותר היה ${best}. ` : `המנוע מעדיף את ${best}. `) + (reasons.length === 1 ? 'סיבה אפשרית: ' : 'סיבות אפשריות: ') + reasons.join(' ');
  }
  // nothing concrete: say so, show the line
  const l = r.best?.line.length ? line(me, r.best.line.slice(0, 4)) : best;
  return b === 'k'
    ? `מהלך טוב יותר היה ${best}. אין כאן טעות פשוטה אחת: ההבדל מתגלה רק אחרי כמה מהלכים.`
    : `המנוע מעדיף את ${best} (${l}). לא נמצאה סיבה פשוטה אחת: ההבדל נובע מחישוב של כמה מהלכים קדימה.`;
}

const FILES_HE = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח'];
const fileHe = (f: string) => FILES_HE[f.charCodeAt(0) - 97] ?? f;


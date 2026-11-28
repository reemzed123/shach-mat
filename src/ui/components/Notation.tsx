/** Hebrew chess notation in the UI: squares (ה4) and moves (♘×ה5+). */
import { sanToHebrew, sanToSpeech, squareHe } from '../../core/chess/hebrew';
import type { Color } from '../../core/chess/game';
import { PieceIcon } from './PieceIcon';

/** A square name in Hebrew, e.g. "ה4". */
export function Sq({ sq }: { sq: string }) {
  return <bdi className="sq" dir="rtl">{squareHe(sq)}</bdi>;
}

/** A move in Hebrew figurine notation. Read right-to-left, like the surrounding text. */
export function MoveText({ san, color }: { san: string; color: Color }) {
  return (
    <bdi dir="rtl" className="san" aria-label={sanToSpeech(san)}>
      {sanToHebrew(san).map((t, i) => t.kind === 'piece'
        ? <PieceIcon key={i} piece={t.piece} color={color} />
        : <span key={i} aria-hidden="true">{t.text}</span>)}
    </bdi>
  );
}

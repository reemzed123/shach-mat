/** Type a move – keyboard and screen-reader access to the board. */
import { useState } from 'react';
import type { Chess, Move } from 'chess.js';
import { parseTypedMove } from '../../core/chess/parseMove';
import { sanToSpeech, squareHe } from '../../core/chess/hebrew';

export function MoveInput({ position, disabled, onMove }: { position: () => Chess; disabled?: boolean; onMove: (m: Move) => boolean | void }) {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const submit = () => {
    const r = parseTypedMove(position(), text);
    if (r.ok) {
      const accepted = onMove(r.move);
      setMsg(accepted === false ? 'המהלך לא התקבל.' : `בוצע: ${sanToSpeech(r.move.san)}`);
      setText('');
    } else if (r.reason === 'ambiguous') {
      setMsg(`כמה כלים יכולים להגיע לשם. כתוב גם את משבצת המוצא, למשל ${r.options!.slice(0, 2).map(m => squareHe(m.from) + squareHe(m.to)).join(' או ')}.`);
    } else if (r.reason === 'illegal') setMsg('המהלך אינו חוקי בעמדה הזו.');
  };
  return (
    <form className="move-input" onSubmit={e => { e.preventDefault(); submit(); }}>
      <label htmlFor="move-input" className="sr-only">הקלד מהלך</label>
      <input id="move-input" className="input" value={text} onChange={e => setText(e.target.value)} disabled={disabled}
        placeholder="הקלד מהלך, למשל ה2ה4" aria-label="הקלד מהלך" autoComplete="off" autoCapitalize="off" spellCheck={false} />
      <button className="btn" type="submit" disabled={disabled || !text.trim()}>בצע</button>
      <p className="move-input-msg" role="status" aria-live="polite">{msg}</p>
    </form>
  );
}

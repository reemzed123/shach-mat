/**
 * לוח חופשי – free board for both sides. Exercises every board feature of phase 1:
 * legal moves, special rules, promotion, end detection, navigation, FEN/PGN.
 */
import { useEffect, useMemo, useState } from 'react';
import { Board, type Promo } from '../board/Board';
import { useGame } from '../board/useGame';
import { MoveList } from '../components/MoveList';
import { Icon } from '../components/Icon';
import { GameSession } from '../../core/chess/game';
import { COLOR_NAME_HE, resultText } from '../../core/chess/notation';
import { LAB_POSITIONS } from '../../content/labPositions';
import { useSettings } from '../../app/settings';
import { RichText } from '../components/RichText';
import { MoveInput } from '../components/MoveInput';

export function BoardLab() {
  const { game, view, act, replace } = useGame();
  const settings = useSettings();
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');
  const [positionId, setPositionId] = useState('start');
  const [fenInput, setFenInput] = useState('');
  const [pgnInput, setPgnInput] = useState('');
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const position = LAB_POSITIONS.find(p => p.id === positionId);
  const turnColor = view.turn === 'w' ? 'white' : 'black';
  const over = view.result.kind !== 'ongoing';

  const onMove = (from: string, to: string, promotion?: Promo) => {
    const m = act(g => g.play({ from, to, promotion }));
    if (!m) setMessage({ kind: 'error', text: 'המהלך אינו חוקי.' });
    else setMessage(null);
  };

  // keyboard navigation – arrows follow the visual (RTL) direction of the buttons
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') act(g => g.back());
      else if (e.key === 'ArrowLeft') act(g => g.forward());
      else if (e.key === 'Home') act(g => g.toStart());
      else if (e.key === 'End') act(g => g.toEnd());
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act]);

  const loadPosition = (id: string) => {
    const p = LAB_POSITIONS.find(x => x.id === id)!;
    replace(new GameSession({ fen: p.fen }));
    setPositionId(id);
    setMessage(null);
  };

  const loadFen = () => {
    try { replace(new GameSession({ fen: fenInput.trim() })); setPositionId(''); setMessage({ kind: 'ok', text: 'העמדה נטענה.' }); }
    catch (e) { setMessage({ kind: 'error', text: 'ה-FEN אינו תקין: ' + (e as Error).message }); }
  };
  const loadPgn = () => {
    try { replace(GameSession.fromPgn(pgnInput)); setPositionId(''); setMessage({ kind: 'ok', text: 'המשחק נטען.' }); }
    catch (e) { setMessage({ kind: 'error', text: 'לא ניתן לקרוא את ה-PGN: ' + (e as Error).message }); }
  };
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); setMessage({ kind: 'ok', text: `${what} הועתק.` }); }
    catch { setMessage({ kind: 'error', text: 'ההעתקה נכשלה. אפשר לסמן ולהעתיק ידנית.' }); setFenInput(text); }
  };

  const status = useMemo(() => {
    if (over) return resultText(view.result);
    return `תור ה${COLOR_NAME_HE[view.turn]}${view.inCheck ? ' – שח!' : ''}`;
  }, [over, view]);

  return (
    <div className="study-layout">
      <section className="board-column">
        <Board
          fen={view.fen}
          orientation={orientation}
          turnColor={turnColor}
          movable={over ? 'none' : turnColor}
          dests={view.dests}
          lastMove={view.lastMove}
          check={view.inCheck}
          isPromotion={(f, t) => game.isPromotion(f, t)}
          onMove={onMove}
          coordinates={settings.coordinates}
          theme={settings.boardTheme}
          pieceSet={settings.pieceSet}
        />
        <nav className="nav-controls" aria-label="ניווט במהלכים">
          <button className="btn icon-btn" onClick={() => act(g => g.toStart())} disabled={view.ply === 0} aria-label="להתחלה" title="להתחלה"><Icon name="first" /></button>
          <button className="btn icon-btn" onClick={() => act(g => g.back())} disabled={view.ply === 0} aria-label="מהלך קודם" title="מהלך קודם"><Icon name="prev" /></button>
          <button className="btn icon-btn" onClick={() => act(g => g.forward())} disabled={view.atEnd} aria-label="מהלך הבא" title="מהלך הבא"><Icon name="next" /></button>
          <button className="btn icon-btn" onClick={() => act(g => g.toEnd())} disabled={view.atEnd} aria-label="לסוף" title="לסוף"><Icon name="last" /></button>
          <span className="nav-sep" />
          <button className="btn icon-btn" onClick={() => setOrientation(o => (o === 'white' ? 'black' : 'white'))} aria-label="היפוך לוח" title="היפוך לוח"><Icon name="flip" /></button>
          <button className="btn icon-btn" onClick={() => { act(g => g.reset()); setMessage(null); }} aria-label="איפוס" title="איפוס"><Icon name="reset" /></button>
        </nav>
      </section>

      <aside className="side-panel">
        <div className={`status-card${over ? ' over' : ''}${view.inCheck && !over ? ' check' : ''}`} role="status" aria-live="polite">
          <span className={`turn-dot ${view.turn}`} aria-hidden="true" />
          {status}
        </div>

        <div className="panel-block">
          <label className="field-label" htmlFor="pos-select">עמדה לתרגול</label>
          <select id="pos-select" className="input" value={positionId} onChange={e => loadPosition(e.target.value)}>
            {positionId === '' && <option value="">עמדה שנטענה</option>}
            {LAB_POSITIONS.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          {position && <p className="hint-text"><RichText text={position.hint} /></p>}
        </div>

        {message && <p className={`msg msg-${message.kind}`} role="alert">{message.text}</p>}
        <MoveInput position={() => game.position()} disabled={over} onMove={m => onMove(m.from, m.to, m.promotion as Promo | undefined)} />

        <div className="panel-block grow">
          <h2 className="panel-title">מהלכים</h2>
          <div className="move-list-scroll">
            <MoveList moves={game.history} startFen={game.startFen} current={view.ply} onSelect={p => act(g => g.goTo(p))} />
          </div>
        </div>

        <details className="panel-block">
          <summary>FEN ו-PGN (מתקדם)</summary>
          <div className="field-row">
            <input className="input ltr" dir="ltr" value={fenInput} onChange={e => setFenInput(e.target.value)} placeholder="הדבק FEN" aria-label="FEN" />
            <button className="btn" onClick={loadFen} disabled={!fenInput.trim()}>טען</button>
          </div>
          <textarea className="input ltr" dir="ltr" rows={3} value={pgnInput} onChange={e => setPgnInput(e.target.value)} placeholder="הדבק PGN" aria-label="PGN" />
          <div className="field-row">
            <button className="btn" onClick={loadPgn} disabled={!pgnInput.trim()}>טען PGN</button>
            <button className="btn" onClick={() => copy(view.fen, 'FEN')}><Icon name="copy" size={16} /> העתק FEN</button>
            <button className="btn" onClick={() => copy(game.pgn(), 'PGN')}><Icon name="copy" size={16} /> העתק PGN</button>
          </div>
        </details>
      </aside>
    </div>
  );
}

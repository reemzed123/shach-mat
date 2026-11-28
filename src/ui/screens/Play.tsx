/**
 * משחק מול המחשב – full game against Stockfish with six learning levels,
 * optional teacher (hints, "what is going on?") or free play.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PieceSymbol } from 'chess.js';
import { Board, type BoardMarks, type Promo } from '../board/Board';
import { useGame } from '../board/useGame';
import { MoveList } from '../components/MoveList';
import { Icon } from '../components/Icon';
import { RichText } from '../components/RichText';
import { GameSession } from '../../core/chess/game';
import { COLOR_NAME_HE, PIECE_NAME_HE, resultText } from '../../core/chess/notation';
import { LAB_POSITIONS } from '../../content/labPositions';
import { useSettings } from '../../app/settings';
import { getEngine } from '../../core/engine/engine';
import { LEVELS, chooseEngineMove, type LevelId } from '../../core/engine/strength';
import { uciToMove, winPercent } from '../../core/engine/uci';
import { hangingPieces, material } from '../../core/analysis/safety';
import { speak, stopSpeaking } from '../../platform/speech';
import { useLevel } from '../../core/progress/store';
import { richTextToSpeech } from '../../core/chess/richTextSpeech';

type SideChoice = 'w' | 'b' | 'random';
interface GameSetup { color: 'w' | 'b'; level: LevelId; startFen: string; teacher: boolean; startLabel: string }
interface Saved extends GameSetup { moves: string[] }

const SAVE_KEY = 'chess-academy.current-game';
const load = (): Saved | null => { try { return JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'); } catch { return null; } };
const save = (s: Saved | null) => { try { if (s) localStorage.setItem(SAVE_KEY, JSON.stringify(s)); else localStorage.removeItem(SAVE_KEY); } catch { /* storage unavailable */ } };

export function Play() {
  const [setup, setSetup] = useState<GameSetup | null>(null);
  const [resume, setResume] = useState<Saved | null>(() => load());

  if (!setup) {
    return <SetupScreen resume={resume} onStart={s => { setResume(null); setSetup(s); }} onDiscard={() => { save(null); setResume(null); }} />;
  }
  return <GameScreen key={JSON.stringify(setup)} setup={setup} initialMoves={(setup as Saved).moves ?? []} onNew={() => { save(null); setSetup(null); }} />;
}

// ---------------------------------------------------------------- setup

function SetupScreen({ resume, onStart, onDiscard }: { resume: Saved | null; onStart: (s: GameSetup) => void; onDiscard: () => void }) {
  const [side, setSide] = useState<SideChoice>('w');
  const [level, setLevel] = useState<LevelId>(useLevel());
  const [teacher, setTeacher] = useState(true);
  const [startId, setStartId] = useState('start');
  const [fen, setFen] = useState('');
  const [error, setError] = useState('');

  const start = () => {
    let startFen = LAB_POSITIONS.find(p => p.id === startId)?.fen ?? LAB_POSITIONS[0].fen;
    let startLabel = LAB_POSITIONS.find(p => p.id === startId)?.title ?? '';
    if (startId === 'fen') {
      try { new GameSession({ fen: fen.trim() }); startFen = fen.trim(); startLabel = 'עמדה מותאמת'; }
      catch { setError('ה-FEN אינו תקין.'); return; }
    }
    const color = side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    onStart({ color, level, teacher, startFen, startLabel });
  };

  return (
    <div className="page-narrow play-setup">
      <h1>משחק מול המחשב</h1>
      {resume && (
        <section className="card resume-card">
          <p><strong>יש משחק שלא הסתיים</strong> ({LEVELS[resume.level - 1].name}, אתה ב{COLOR_NAME_HE[resume.color]}, {resume.moves.length} מהלכים).</p>
          <div className="field-row">
            <button className="btn btn-primary" onClick={() => onStart(resume)}>המשך את המשחק</button>
            <button className="btn" onClick={onDiscard}>התחל משחק חדש</button>
          </div>
        </section>
      )}

      <section className="card">
        <h2>באיזה צבע תשחק?</h2>
        <div className="segmented" role="radiogroup" aria-label="צבע">
          {([['w', 'לבן'], ['b', 'שחור'], ['random', 'אקראי']] as [SideChoice, string][]).map(([id, name]) => (
            <button key={id} role="radio" aria-checked={side === id} className={side === id ? 'selected' : ''} onClick={() => setSide(id)}>{name}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>רמת המחשב</h2>
        <div className="level-grid" role="radiogroup" aria-label="רמת המחשב">
          {LEVELS.map(l => (
            <button key={l.id} role="radio" aria-checked={level === l.id} className={`level-option${level === l.id ? ' selected' : ''}`} onClick={() => setLevel(l.id)}>
              <span className="level-num">{l.id}</span>
              <span className="level-name">{l.name}</span>
              <span className="level-desc">{l.description}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>מאיפה מתחילים?</h2>
        <select className="input" value={startId} onChange={e => setStartId(e.target.value)} aria-label="עמדת התחלה">
          {LAB_POSITIONS.filter(p => p.id !== 'threefold').map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
          <option value="fen">עמדה משלי (FEN)</option>
        </select>
        {startId === 'fen' && <input className="input ltr" dir="ltr" style={{ marginTop: 8 }} value={fen} onChange={e => { setFen(e.target.value); setError(''); }} placeholder="הדבק FEN" aria-label="FEN" />}
        {error && <p className="msg msg-error">{error}</p>}
      </section>

      <section className="card">
        <h2>מורה</h2>
        <label className="toggle"><input type="radio" name="teacher" checked={teacher} onChange={() => setTeacher(true)} /> עם מורה: אפשר לבקש רמז והסבר, והמורה מזהיר מכלים בסכנה</label>
        <label className="toggle"><input type="radio" name="teacher" checked={!teacher} onChange={() => setTeacher(false)} /> משחק חופשי: בלי עזרה, כמו במשחק אמיתי</label>
      </section>

      <button className="btn btn-primary btn-large" onClick={start}>התחל לשחק</button>
    </div>
  );
}

// ---------------------------------------------------------------- game

interface TeacherNote { title: string; lines: string[]; marks?: BoardMarks }

function GameScreen({ setup, initialMoves, onNew }: { setup: GameSetup; initialMoves: string[]; onNew: () => void }) {
  const { game, view, act } = useGame({ fen: setup.startFen });
  const settings = useSettings();
  const [thinking, setThinking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [engineError, setEngineError] = useState('');
  const [note, setNote] = useState<TeacherNote | null>(null);
  const [hintStage, setHintStage] = useState(0);
  const hintCache = useRef<{ fen: string; uci: string } | null>(null);
  const [orientation, setOrientation] = useState<'white' | 'black'>(setup.color === 'w' ? 'white' : 'black');
  const restored = useRef(false);
  const engine = getEngine();
  const level = LEVELS[setup.level - 1];

  // restore saved moves once
  if (!restored.current) {
    restored.current = true;
    for (const m of initialMoves) game.play(uciToMove(m));
  }

  const uciMoves = useCallback(() => game.history.map(m => m.from + m.to + (m.promotion ?? '')), [game]);
  const over = view.result.kind !== 'ongoing';
  const userTurn = view.turn === setup.color;
  const viewingPast = !view.atEnd;

  // persist after every move
  useEffect(() => {
    if (over) save(null);
    else save({ ...setup, moves: uciMoves() });
  }, [view.fen, over, setup, uciMoves]);

  // engine's turn
  useEffect(() => {
    if (over || paused || userTurn || !game.atEnd) return;
    let cancelled = false;
    setThinking(true);
    const started = Date.now();
    chooseEngineMove(engine, setup.level, game.startFen, uciMoves(), game.position())
      .then(async uci => {
        const wait = Math.max(0, 450 - (Date.now() - started)); // let young players see whose turn it is
        await new Promise(r => setTimeout(r, wait));
        if (cancelled || !uci) return;
        act(g => g.play(uciToMove(uci)));
      })
      .catch(e => { console.error(e); setEngineError('מנוע השחמט לא הצליח לפעול בדפדפן הזה.'); })
      .finally(() => { if (!cancelled) setThinking(false); });
    return () => { cancelled = true; engine.stop(); setThinking(false); };
  }, [view.fen, userTurn, over, paused, game, engine, setup.level, uciMoves, act]);

  // teacher's automatic warning after the engine moved: your piece is in danger
  useEffect(() => {
    if (!setup.teacher || !userTurn || over || !game.atEnd || game.ply === 0) return;
    const pos = game.position();
    const mine = hangingPieces(pos, setup.color);
    if (mine.length && setup.level <= 4) {
      const p = mine[0];
      setNote({
        title: 'שים לב!',
        lines: [`ה${PIECE_NAME_HE[p.piece]} שלך ב-{${p.square}} מותקף${p.reason === 'undefended' ? ' ואף כלי לא שומר עליו' : ' על ידי כלי זול ממנו'}.`],
        marks: { squares: [{ square: p.square, kind: 'threat' }], arrows: p.attackers.slice(0, 2).map(a => ({ from: a, to: p.square, color: 'red' as const })) },
      });
    } else setNote(null);
    setHintStage(0);
  }, [view.fen]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (from: string, to: string, promotion?: Promo) => {
    stopSpeaking();
    act(g => g.play({ from, to, promotion }));
    setNote(null);
    setHintStage(0);
  };

  const takeBack = () => {
    engine.stop();
    // return to the user's turn: remove the engine reply and the user's move
    act(g => { g.toEnd(); const n = g.turn === setup.color ? 2 : 1; g.takeBack(Math.min(n, g.length)); });
    setNote(null);
  };

  const hint = async () => {
    const pos = game.position();
    const mine = hangingPieces(pos, setup.color);
    if (hintStage === 0 && mine.length) {
      const p = mine[0];
      setNote({ title: 'רמז', lines: [`לפני הכול: ה${PIECE_NAME_HE[p.piece]} שלך ב-{${p.square}} בסכנה. איך אפשר להציל אותו?`], marks: { squares: [{ square: p.square, kind: 'threat' }] } });
      setHintStage(1);
      return;
    }
    // one recommendation per position, so successive hint stages stay consistent
    let uci = hintCache.current?.fen === view.fen ? hintCache.current.uci : null;
    if (!uci) {
      setNote({ title: 'רמז', lines: ['חושב…'] });
      const res = await engine.search({ startFen: game.startFen, moves: uciMoves(), depth: 14 });
      if (!res.bestmove) return;
      uci = res.bestmove;
      hintCache.current = { fen: view.fen, uci };
    }
    const mv = uciToMove(uci);
    const piece = pos.get(mv.from as never)?.type as PieceSymbol;
    const san = pos.move(mv).san;
    if (hintStage <= 1) {
      setNote({ title: 'רמז', lines: [`נסה להזיז את ה${PIECE_NAME_HE[piece]} שב-{${mv.from}}.`, 'לחץ שוב על "רמז" כדי לראות לאן.'], marks: { squares: [{ square: mv.from, kind: 'focus' }] } });
      setHintStage(2);
    } else {
      const facts: string[] = [`המהלך המומלץ: {${setup.color}:${san}}.`];
      if (san.includes('x')) facts.push('המהלך אוכל כלי של היריב.');
      if (san.endsWith('#')) facts.push('זה שחמט!');
      else if (san.endsWith('+')) facts.push('המהלך נותן שח.');
      setNote({ title: 'רמז', lines: facts, marks: { arrows: [{ from: mv.from, to: mv.to, color: 'green' }] } });
      setHintStage(0);
    }
  };

  const explain = async () => {
    const pos = game.position();
    const me = setup.color, them = me === 'w' ? 'b' : 'w';
    setNote({ title: 'מה קורה בעמדה?', lines: ['בודק…'] });
    const res = await engine.search({ startFen: game.startFen, moves: uciMoves(), depth: 12 });
    const score = res.lines[0]?.score;
    const lines: string[] = [];
    const marks: BoardMarks = { squares: [], arrows: [] };
    if (pos.inCheck()) lines.push(pos.turn() === me ? '**המלך שלך בשח!** חייבים להציל אותו לפני כל דבר אחר.' : 'המלך של היריב בשח.');
    // who is better – from the user's point of view
    if (score) {
      const wpMover = winPercent(score);
      const wpMe = pos.turn() === me ? wpMover : 100 - wpMover;
      lines.push(evalInWords(wpMe, setup.level));
    }
    const mat = material(pos);
    const diff = me === 'w' ? mat.diff : -mat.diff;
    if (diff !== 0) lines.push(diff > 0 ? `בספירת כלים יש לך יותר: בערך ${diff} ${diff === 1 ? 'נקודה' : 'נקודות'}.` : `בספירת כלים ליריב יש יותר: בערך ${-diff} ${diff === -1 ? 'נקודה' : 'נקודות'}.`);
    else lines.push('בספירת כלים המצב שווה.');
    for (const p of hangingPieces(pos, me).slice(0, 2)) {
      lines.push(`ה${PIECE_NAME_HE[p.piece]} שלך ב-{${p.square}} בסכנה.`);
      marks.squares!.push({ square: p.square, kind: 'threat' });
    }
    for (const p of hangingPieces(pos, them).slice(0, 2)) {
      lines.push(`ה${PIECE_NAME_HE[p.piece]} של היריב ב-{${p.square}} מותקף ואינו מוגן מספיק. כדאי לבדוק אם אפשר לאכול אותו בבטחה.`);
      marks.squares!.push({ square: p.square, kind: 'target' });
    }
    setNote({ title: 'מה קורה בעמדה?', lines, marks });
  };

  const say = () => { if (note) speak(richTextToSpeech(note.title + '. ' + note.lines.join(' ')), settings.speechRate); };
  useEffect(() => { if (note && settings.speech && setup.level <= 2 && !note.lines.includes('חושב…') && !note.lines.includes('בודק…')) say(); }, [note]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopSpeaking(); engine.stop(); }, [engine]);

  const status = useMemo(() => {
    if (over) return resultText(view.result);
    if (paused) return 'המשחק מושהה';
    if (thinking) return 'המחשב חושב…';
    return userTurn ? `תורך${view.inCheck ? ' – אתה בשח!' : ''}` : 'תור המחשב';
  }, [over, paused, thinking, userTurn, view]);

  const myColor = setup.color === 'w' ? 'white' : 'black';
  return (
    <div className="study-layout">
      <section className="board-column">
        <Board
          fen={view.fen}
          orientation={orientation}
          turnColor={view.turn === 'w' ? 'white' : 'black'}
          movable={!over && !paused && userTurn && !viewingPast && !thinking ? myColor : 'none'}
          dests={view.dests}
          lastMove={view.lastMove}
          check={view.inCheck}
          marks={note?.marks}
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
        </nav>
      </section>

      <aside className="side-panel">
        <div className={`status-card${over ? ' over' : ''}${view.inCheck && !over ? ' check' : ''}`} role="status" aria-live="polite">
          <span className={`turn-dot ${view.turn}`} aria-hidden="true" />
          {status}
          {thinking && <span className="spinner" aria-hidden="true" />}
        </div>
        <p className="game-meta">{level.name} · אתה משחק ב{COLOR_NAME_HE[setup.color]} · {setup.teacher ? 'עם מורה' : 'משחק חופשי'}</p>
        {engineError && <p className="msg msg-error">{engineError}</p>}
        {viewingPast && !over && <p className="msg msg-ok">אתה מסתכל על מהלך קודם. <button className="link-btn" onClick={() => act(g => g.toEnd())}>חזור לעמדה הנוכחית</button></p>}

        {setup.teacher && note && (
          <div className="teacher-note" role="region" aria-label="המורה">
            <div className="teacher-head">
              <strong>{note.title}</strong>
              {settings.speech && <button className="btn btn-ghost icon-btn" onClick={say} aria-label="הקרא">🔊</button>}
            </div>
            {note.lines.map((l, i) => <p key={i}><RichText text={l} /></p>)}
          </div>
        )}

        <div className="action-row">
          {setup.teacher && <button className="btn" onClick={hint} disabled={over || !userTurn || thinking || paused || viewingPast}>💡 רמז</button>}
          {setup.teacher && <button className="btn" onClick={explain} disabled={thinking || paused}>🔎 מה קורה בעמדה?</button>}
          <button className="btn" onClick={takeBack} disabled={game.length === 0 || paused}>↩ בטל מהלך</button>
          <button className="btn" onClick={() => { setPaused(p => !p); engine.stop(); }} disabled={over}>{paused ? '▶ המשך' : '⏸ השהה'}</button>
          <button className="btn" onClick={onNew}>משחק חדש</button>
        </div>

        <div className="panel-block grow">
          <h2 className="panel-title">מהלכים</h2>
          <div className="move-list-scroll">
            <MoveList moves={game.history} startFen={game.startFen} current={view.ply} onSelect={p => act(g => g.goTo(p))} />
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Position assessment in words, simpler for younger levels. */
function evalInWords(wpMe: number, level: LevelId): string {
  const kid = level <= 2;
  if (wpMe >= 90) return kid ? 'אתה מנצח! המשך כך ותיזהר מטעויות.' : 'יש לך יתרון גדול, כנראה מנצח.';
  if (wpMe >= 65) return kid ? 'המצב שלך טוב יותר.' : 'יש לך יתרון ברור.';
  if (wpMe >= 55) return kid ? 'המצב שלך קצת יותר טוב.' : 'יש לך יתרון קטן.';
  if (wpMe > 45) return 'העמדה שקולה: לאף צד אין יתרון של ממש.';
  if (wpMe > 35) return kid ? 'ליריב קצת יותר טוב. אפשר להילחם!' : 'ליריב יתרון קטן.';
  if (wpMe > 10) return kid ? 'ליריב יותר טוב. חפש איך להגן ולהחזיר כלים.' : 'ליריב יתרון ברור.';
  return kid ? 'ליריב יתרון גדול. נסה להגן ככל האפשר ולחפש הזדמנויות.' : 'ליריב יתרון גדול.';
}

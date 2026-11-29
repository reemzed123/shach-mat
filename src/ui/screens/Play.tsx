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
import { MoveInput } from '../components/MoveInput';
import { GameSession } from '../../core/chess/game';
import { COLOR_NAME_HE, PIECE_NAME_HE, resultText } from '../../core/chess/notation';
import { LAB_POSITIONS } from '../../content/labPositions';
import { useSettings } from '../../app/settings';
import { getEngine } from '../../core/engine/engine';
import { LEVELS, chooseEngineMove, type LevelId } from '../../core/engine/strength';
import { uciToMove } from '../../core/engine/uci';
import { hangingPieces } from '../../core/analysis/safety';
import { getTutorEngine, opponentThreat, reviewMove, analyse, type Threat } from '../../core/tutor/review';
import { explainReview } from '../../core/tutor/explain';
import { isMistake } from '../../core/tutor/classify';
import { describePosition, threatText } from '../../core/tutor/position';
import { saveLastGame } from '../../core/tutor/lastGame';
import { speak, stopSpeaking } from '../../platform/speech';
import { useLevel, useProgress } from '../../core/progress/store';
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
  // a scenario can hand over its position ("play a full game from here"); read it once
  const [handed] = useState<string | null>(() => {
    try { const f = sessionStorage.getItem('chess-academy.play-from'); sessionStorage.removeItem('chess-academy.play-from'); return f; } catch { return null; }
  });
  const [side, setSide] = useState<SideChoice>(handed ? (handed.split(' ')[1] as 'w' | 'b') : 'w');
  const [level, setLevel] = useState<LevelId>(useLevel());
  const [teacher, setTeacher] = useState(true);
  const [startId, setStartId] = useState(handed ? 'fen' : 'start');
  const [fen, setFen] = useState(handed ?? '');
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

interface TeacherNote { title: string; lines: string[]; marks?: BoardMarks; tone?: 'great' | 'good' | 'neutral' | 'warn' | 'bad' | 'info' }

function GameScreen({ setup, initialMoves, onNew }: { setup: GameSetup; initialMoves: string[]; onNew: () => void }) {
  const { game, view, act } = useGame({ fen: setup.startFen });
  const settings = useSettings();
  const [thinking, setThinking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [engineError, setEngineError] = useState('');
  /** Tutor's comment on the learner's last move. */
  const [moveNote, setMoveNote] = useState<TeacherNote | null>(null);
  /** Tutor's warning / hint / explanation about the current position. */
  const [note, setNote] = useState<TeacherNote | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [hold, setHold] = useState(false); // tutor stopped the game after a mistake
  const [hintStage, setHintStage] = useState(0);
  const hintCache = useRef<{ fen: string; uci: string } | null>(null);
  const threatRef = useRef<{ fen: string; threat: Threat | null } | null>(null);
  const [orientation, setOrientation] = useState<'white' | 'black'>(setup.color === 'w' ? 'white' : 'black');
  const restored = useRef(false);
  const recorded = useRef(false);
  const recordGame = useProgress(s => s.recordGame);
  const engine = getEngine();
  const tutor = getTutorEngine();
  const level = LEVELS[setup.level - 1];
  const opponent = setup.color === 'w' ? 'b' : 'w';

  // restore saved moves once
  if (!restored.current) {
    restored.current = true;
    for (const m of initialMoves) game.play(uciToMove(m));
  }

  const uciMoves = useCallback(() => game.history.map(m => m.from + m.to + (m.promotion ?? '')), [game]);
  const over = view.result.kind !== 'ongoing';
  const userTurn = view.turn === setup.color;
  const viewingPast = !view.atEnd;

  // persist after every move; keep finished games for analysis
  useEffect(() => {
    if (over && !recorded.current && game.ply > 0) {
      recorded.current = true;
      const r = view.result;
      recordGame(r.kind === 'checkmate' ? (r.winner === setup.color ? 'won' : 'lost') : 'drawn', setup.level);
    }
    if (over) { save(null); saveLastGame({ startFen: game.startFen, moves: uciMoves(), color: setup.color, level: setup.level, result: resultText(view.result) }); }
    else save({ ...setup, moves: uciMoves() });
  }, [view.fen, over, setup, uciMoves]); // eslint-disable-line react-hooks/exhaustive-deps

  // engine's turn (waits while the tutor reviews or holds after a mistake)
  useEffect(() => {
    if (over || paused || userTurn || !game.atEnd || reviewing || hold) return;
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
  }, [view.fen, userTurn, over, paused, game, engine, setup.level, uciMoves, act, reviewing, hold]);

  // after the opponent moved: what does it threaten? (automatic for levels 1–4)
  useEffect(() => {
    setHintStage(0);
    if (!setup.teacher || !userTurn || over || !game.atEnd || game.ply === 0) { if (!userTurn) setNote(null); return; }
    let cancelled = false;
    const fen = view.fen;
    const moves = uciMoves();
    opponentThreat(tutor, game.startFen, moves).then(t => {
      if (cancelled) return;
      threatRef.current = { fen, threat: t };
      if (t && setup.level <= 4) {
        const tt = threatText(t, opponent, setup.level);
        setNote({ title: 'שים לב!', lines: [tt.text], marks: tt.marks, tone: 'warn' });
      } else setNote(null);
    }).catch(() => undefined);
    // warm the cache for reviewing the learner's coming move
    analyse(tutor, game.startFen, moves).catch(() => undefined);
    return () => { cancelled = true; };
  }, [view.fen]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = async (from: string, to: string, promotion?: Promo) => {
    stopSpeaking();
    const before = uciMoves();
    const m = act(g => g.play({ from, to, promotion }));
    setNote(null);
    setHintStage(0);
    if (!m || !setup.teacher) { setMoveNote(null); return; }
    setReviewing(true);
    setMoveNote({ title: 'המורה בודק את המהלך…', lines: [], tone: 'info' });
    try {
      const r = await reviewMove(tutor, game.startFen, before, m.from + m.to + (m.promotion ?? ''));
      const e = explainReview(r, setup.level);
      const stop = isMistake(r.quality) || (r.quality === 'inaccuracy' && setup.level <= 2);
      const interesting = r.findings.some(f => ['creates-threat', 'wins-material', 'mate', 'saves-piece', 'castles'].includes(f.kind)) || setup.level <= 2;
      const show = r.quality === 'inaccuracy' || isMistake(r.quality) || interesting;
      setMoveNote(show ? { title: e.headline, lines: e.lines, marks: e.marks, tone: e.tone } : null);
      if (stop && !game.result().kind.startsWith('checkmate')) setHold(true);
    } catch { setMoveNote(null); }
    finally { setReviewing(false); }
  };

  const takeBack = () => {
    engine.stop();
    // return to the user's turn: remove the engine reply and the user's move
    act(g => { g.toEnd(); const n = g.turn === setup.color ? 2 : 1; g.takeBack(Math.min(n, g.length)); });
    setNote(null); setMoveNote(null); setHold(false);
  };
  const retryMove = () => { act(g => { g.toEnd(); g.takeBack(1); }); setMoveNote(null); setHold(false); };

  const hint = async () => {
    const pos = game.position();
    const t = threatRef.current?.fen === view.fen ? threatRef.current.threat : null;
    if (hintStage === 0 && t) {
      const tt = threatText(t, opponent, setup.level);
      setNote({ title: 'רמז', lines: ['לפני הכול, בדוק מה היריב רוצה:', tt.text], marks: tt.marks, tone: 'info' });
      setHintStage(1);
      return;
    }
    const mine = hangingPieces(pos, setup.color);
    if (hintStage === 0 && mine.length) {
      const p = mine[0];
      setNote({ title: 'רמז', lines: [`לפני הכול: ה${PIECE_NAME_HE[p.piece]} שלך ב-{${p.square}} בסכנה. איך אפשר להציל אותו?`], marks: { squares: [{ square: p.square, kind: 'threat' }] }, tone: 'info' });
      setHintStage(1);
      return;
    }
    // one recommendation per position, so successive hint stages stay consistent
    let uci = hintCache.current?.fen === view.fen ? hintCache.current.uci : null;
    if (!uci) {
      setNote({ title: 'רמז', lines: ['חושב…'], tone: 'info' });
      const res = await engine.search({ startFen: game.startFen, moves: uciMoves(), depth: 14 });
      if (!res.bestmove) return;
      uci = res.bestmove;
      hintCache.current = { fen: view.fen, uci };
    }
    const mv = uciToMove(uci);
    const piece = pos.get(mv.from as never)?.type as PieceSymbol;
    const san = pos.move(mv).san;
    if (hintStage <= 1) {
      setNote({ title: 'רמז', lines: [`נסה להזיז את ה${PIECE_NAME_HE[piece]} שב-{${mv.from}}.`, 'לחץ שוב על "רמז" כדי לראות לאן.'], marks: { squares: [{ square: mv.from, kind: 'focus' }] }, tone: 'info' });
      setHintStage(2);
    } else {
      const facts: string[] = [`המהלך המומלץ: {${setup.color}:${san}}.`];
      if (san.includes('x')) facts.push('המהלך אוכל כלי של היריב.');
      if (san.endsWith('#')) facts.push('זה שחמט!');
      else if (san.endsWith('+')) facts.push('המהלך נותן שח.');
      setNote({ title: 'רמז', lines: facts, marks: { arrows: [{ from: mv.from, to: mv.to, color: 'green' }] }, tone: 'info' });
      setHintStage(0);
    }
  };

  const explain = async () => {
    setNote({ title: 'מה קורה בעמדה?', lines: ['בודק…'], tone: 'info' });
    const moves = uciMoves();
    const [lines, threat] = await Promise.all([
      analyse(tutor, game.startFen, moves, 12),
      game.turn === setup.color ? opponentThreat(tutor, game.startFen, moves) : Promise.resolve(null),
    ]);
    const d = describePosition({ startFen: game.startFen, moves, me: setup.color, lines, threat, level: setup.level });
    setNote({ title: 'מה קורה בעמדה?', lines: d.lines, marks: d.marks, tone: 'info' });
  };

  const sayNote = (n: TeacherNote, quiet = false) => { void speak(richTextToSpeech(n.title + '. ' + n.lines.join(' ')), settings.speechRate, { quiet }); };
  useEffect(() => { if (moveNote && moveNote.lines.length && settings.speech && setup.level <= 2) sayNote(moveNote, true); }, [moveNote]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (note && settings.speech && setup.level <= 2 && !note.lines.includes('חושב…') && !note.lines.includes('בודק…')) sayNote(note, true); }, [note]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { stopSpeaking(); engine.stop(); }, [engine]);

  const status = useMemo(() => {
    if (over) return resultText(view.result);
    if (paused) return 'המשחק מושהה';
    if (hold) return 'המורה עצר את המשחק';
    if (reviewing) return 'המורה בודק…';
    if (thinking) return 'המחשב חושב…';
    return userTurn ? `תורך${view.inCheck ? ' – אתה בשח!' : ''}` : 'תור המחשב';
  }, [over, paused, thinking, userTurn, view, hold, reviewing]);

  const myColor = setup.color === 'w' ? 'white' : 'black';
  const shownMarks = note?.marks ?? moveNote?.marks;
  const noteBox = (n: TeacherNote, extra?: React.ReactNode) => (
    <div className={`teacher-note tone-${n.tone ?? 'info'}`} role="region" aria-label="המורה">
      <div className="teacher-head">
        <strong>{n.title}</strong>
        {settings.speech && n.lines.length > 0 && <button className="btn btn-ghost icon-btn" onClick={() => sayNote(n)} aria-label="הקרא">🔊</button>}
      </div>
      {n.lines.map((l, i) => <p key={i}><RichText text={l} /></p>)}
      {extra}
    </div>
  );
  return (
    <div className="study-layout">
      <section className="board-column">
        <Board
          fen={view.fen}
          orientation={orientation}
          turnColor={view.turn === 'w' ? 'white' : 'black'}
          movable={!over && !paused && userTurn && !viewingPast && !thinking && !hold && !reviewing ? myColor : 'none'}
          dests={view.dests}
          lastMove={view.lastMove}
          check={view.inCheck}
          marks={shownMarks}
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
          {(thinking || reviewing) && <span className="spinner" aria-hidden="true" />}
        </div>
        <p className="game-meta">{level.name} · אתה משחק ב{COLOR_NAME_HE[setup.color]} · {setup.teacher ? 'עם מורה' : 'משחק חופשי'}</p>
        {engineError && <p className="msg msg-error">{engineError}</p>}
        {viewingPast && !over && <p className="msg msg-ok">אתה מסתכל על מהלך קודם. <button className="link-btn" onClick={() => act(g => g.toEnd())}>חזור לעמדה הנוכחית</button></p>}

        {setup.teacher && moveNote && noteBox(moveNote, hold && (
          <div className="field-row">
            <button className="btn btn-primary" onClick={retryMove}>↩ נסה מהלך אחר</button>
            <button className="btn" onClick={() => setHold(false)}>המשך בכל זאת</button>
          </div>
        ))}
        {setup.teacher && note && !hold && noteBox(note)}

        {over && (
          <div className="teacher-note tone-info">
            <p><strong>המשחק נגמר.</strong> רוצה לראות מה היו הרגעים החשובים?</p>
            <a className="btn btn-primary" href="#/review">🔍 נתח את המשחק</a>
          </div>
        )}

        <MoveInput position={() => game.position()} disabled={over || paused || !userTurn || viewingPast || thinking || hold || reviewing}
          onMove={m => { void onMove(m.from, m.to, m.promotion as Promo | undefined); }} />
        <div className="action-row">
          {setup.teacher && <button className="btn" onClick={hint} disabled={over || !userTurn || thinking || paused || viewingPast || hold || reviewing}>💡 רמז</button>}
          {setup.teacher && <button className="btn" onClick={explain} disabled={thinking || paused || hold || reviewing}>🔎 מה קורה בעמדה?</button>}
          <button className="btn" onClick={takeBack} disabled={game.length === 0 || paused || reviewing}>↩ בטל מהלך</button>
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

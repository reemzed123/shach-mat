/**
 * One view per step type. Every view renders the shared layout (board + teacher panel)
 * through <StepFrame>, and reports to the player: mistakes, use of the solution, completion.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Chess, Move } from 'chess.js';
import { Board, type BoardMarks, type Promo } from '../board/Board';
import { RichText } from '../components/RichText';
import { useSettings } from '../../app/settings';
import { speak, stopSpeaking } from '../../platform/speech';
import { playSound } from '../../platform/sound';
import { MoveInput } from '../components/MoveInput';
import { richTextToSpeech } from '../../core/chess/richTextSpeech';
import type { LevelId } from '../../core/engine/strength';
import { chooseEngineMove } from '../../core/engine/strength';
import { getEngine } from '../../core/engine/engine';
import { uciToMove } from '../../core/engine/uci';
import { material } from '../../core/analysis/safety';
import { GameSession } from '../../core/chess/game';
import {
  collectDests, collectMove, collectStart, goalStatus, judgeMove, loadPosition, pickText, playSan, stripSan,
  type CollectState, type GoalStatus,
} from '../../core/lessons/runner';
import type {
  ChoiceStep, CollectStep, DemoStep, ExplainStep, LText, MovesStep, PlanStep, PlayoutStep, SquaresStep, Step,
} from '../../core/lessons/types';

export interface StepProps<S extends Step> {
  step: S;
  level: LevelId;
  /** Called once when the step's task is done (explain/demo: when the learner may continue). */
  onDone: () => void;
  onMistake: () => void;
  onSolutionShown: () => void;
  footer: ReactNode; // navigation buttons from the player
}

type Feedback = { kind: 'ok' | 'error' | 'info'; text: string } | null;

const turnOf = (fen: string) => (fen.split(' ')[1] === 'b' ? 'black' : 'white');
const lastMoveOf = (m?: Move | null): [string, string] | undefined => (m ? [m.from, m.to] : undefined);
const dests = (c: Chess) => {
  const d = new Map<string, string[]>();
  for (const m of c.moves({ verbose: true })) (d.get(m.from) ?? d.set(m.from, []).get(m.from)!).push(m.to);
  return d;
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- shared frame

function useSpeech(text: string, auto: boolean) {
  const { speech, speechRate } = useSettings();
  const say = () => { void speak(richTextToSpeech(text), speechRate); };
  useEffect(() => {
    // automatic reading stays quiet on failure; pressing 🔊 always reports a problem
    if (speech && auto && text) void speak(richTextToSpeech(text), speechRate, { quiet: true });
    return () => stopSpeaking();
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps
  return speech ? say : undefined;
}

interface FrameProps {
  level: LevelId;
  title?: string;
  text: string;
  board?: React.ComponentProps<typeof Board>;
  feedback?: Feedback;
  children?: ReactNode;
  footer: ReactNode;
}

export function StepFrame({ level, title, text, board, feedback, children, footer }: FrameProps) {
  const settings = useSettings();
  const say = useSpeech(text, level <= 2);
  const soundOn = settings.sound;
  useEffect(() => {
    if (!soundOn || !feedback) return;
    if (feedback.kind === 'ok') playSound('success'); else if (feedback.kind === 'error') playSound('error');
  }, [feedback?.text]); // eslint-disable-line react-hooks/exhaustive-deps
  const sayFeedback = useSpeech(feedback?.text ?? '', level <= 2);
  return (
    <div className={board ? 'study-layout' : 'study-layout no-board'}>
      {board && (
        <section className="board-column">
          <Board coordinates={settings.coordinates} theme={settings.boardTheme} pieceSet={settings.pieceSet} {...board} />
        </section>
      )}
      <aside className="side-panel lesson-panel">
        {title && <h2 className="step-title"><RichText text={title} /></h2>}
        <div className="lesson-text">
          <RichText text={text} />
          {say && <button className="btn btn-ghost speak-btn" onClick={say} aria-label="הקרא">🔊</button>}
        </div>
        {children}
        {feedback && (
          <div className={`feedback feedback-${feedback.kind}`} role="status" aria-live="polite">
            <RichText text={feedback.text} />
            {sayFeedback && feedback.kind !== 'info' && <button className="btn btn-ghost speak-btn" onClick={sayFeedback} aria-label="הקרא">🔊</button>}
          </div>
        )}
        <div className="lesson-footer">{footer}</div>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------- explain

export function ExplainView({ step, level, onDone, footer }: StepProps<ExplainStep>) {
  useEffect(() => { onDone(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = step.fen ? loadPosition(step.fen) : null;
  return (
    <StepFrame level={level} title={step.title} text={pickText(step.text, level)} footer={footer}
      board={pos ? { fen: pos.fen(), turnColor: turnOf(pos.fen()), orientation: step.orientation, marks: step.marks } : undefined} />
  );
}

// ---------------------------------------------------------------- demo

export function DemoView({ step, level, onDone, footer }: StepProps<DemoStep>) {
  const [i, setI] = useState(0); // moves shown
  const positions = useMemo(() => {
    const out: { fen: string; move?: Move }[] = [{ fen: loadPosition(step.fen).fen() }];
    let pos = loadPosition(step.fen);
    for (const m of step.moves) { const r = playSan(pos, m.san); pos = r.pos; out.push({ fen: pos.fen(), move: r.move }); }
    return out;
  }, [step]);
  const done = i === step.moves.length;
  useEffect(() => { if (done) onDone(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = positions[i];
  const moveText = i > 0 ? pickText(step.moves[i - 1].text, level) : '';
  const marks = i > 0 ? step.moves[i - 1].marks : step.marks;
  return (
    <StepFrame level={level} title={step.title} text={moveText || pickText(step.text, level)} footer={footer}
      board={{ fen: cur.fen, turnColor: turnOf(cur.fen), orientation: step.orientation, marks, lastMove: lastMoveOf(cur.move) }}>
      <div className="demo-controls">
        <button className="btn" onClick={() => setI(0)} disabled={i === 0}>↺ מההתחלה</button>
        <button className="btn" onClick={() => setI(x => Math.max(0, x - 1))} disabled={i === 0}>מהלך קודם</button>
        <button className="btn btn-primary" onClick={() => setI(x => Math.min(step.moves.length, x + 1))} disabled={done}>
          {i === 0 ? '▶ הצג את המהלך' : 'המהלך הבא'} ({i}/{step.moves.length})
        </button>
      </div>
    </StepFrame>
  );
}

// ---------------------------------------------------------------- squares

export function SquaresView({ step, level, onDone, onMistake, onSolutionShown, footer }: StepProps<SquaresStep>) {
  const [found, setFound] = useState<string[]>([]);
  const [wrongSq, setWrongSq] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const done = found.length === step.answer.length;
  const pos = useMemo(() => loadPosition(step.fen), [step.fen]);

  const click = (sq: string) => {
    if (done) return;
    if (step.answer.includes(sq)) {
      if (found.includes(sq)) return;
      const next = [...found, sq];
      setFound(next);
      setWrongSq(null);
      if (next.length === step.answer.length) { setFeedback({ kind: 'ok', text: pickText(step.success, level) }); onDone(); }
      else setFeedback({ kind: 'info', text: `נכון! מצאת ${next.length} מתוך ${step.answer.length}.` });
    } else {
      setWrongSq(sq);
      onMistake();
      setFeedback({ kind: 'error', text: pickText(step.wrong?.[sq] ?? step.wrong?.default ?? 'לא זאת. נסה שוב!', level) });
    }
  };
  const showAll = () => { setFound(step.answer); onSolutionShown(); setFeedback({ kind: 'info', text: pickText(step.success, level) }); onDone(); };

  const marks: BoardMarks = {
    ...step.marks,
    squares: [
      ...(step.marks?.squares ?? []),
      ...found.map(sq => ({ square: sq, kind: 'target' as const })),
      ...(wrongSq ? [{ square: wrongSq, kind: 'threat' as const }] : []),
    ],
  };
  return (
    <StepFrame level={level} title={step.title} text={pickText(step.prompt, level)} feedback={feedback} footer={footer}
      board={{ fen: pos.fen(), turnColor: turnOf(pos.fen()), orientation: step.orientation, marks, onSquareClick: click }}>
      <p className="task-hint">לחץ על המשבצות בלוח. {step.answer.length > 1 && `צריך למצוא ${step.answer.length}.`}</p>
      {!done && <button className="btn btn-ghost" onClick={showAll}>הראה לי את התשובה</button>}
    </StepFrame>
  );
}

// ---------------------------------------------------------------- choice

export function ChoiceView({ step, level, onDone, onMistake, footer }: StepProps<ChoiceStep>) {
  const [tried, setTried] = useState<number[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const solved = chosen !== null && !!step.options[chosen].correct;
  const pick = (i: number) => {
    if (solved || tried.includes(i)) return;
    setChosen(i); setTried(t => [...t, i]);
    if (step.options[i].correct) onDone(); else onMistake();
  };
  const opt = chosen !== null ? step.options[chosen] : null;
  const pos = step.fen ? loadPosition(step.fen) : null;
  return (
    <StepFrame level={level} title={step.title} text={pickText(step.prompt, level)} footer={footer}
      feedback={opt ? { kind: opt.correct ? 'ok' : 'error', text: pickText(opt.feedback, level) } : null}
      board={pos ? { fen: pos.fen(), turnColor: turnOf(pos.fen()), orientation: step.orientation, marks: opt?.marks ?? step.marks } : undefined}>
      <div className="choices" role="list">
        {step.options.map((o, i) => (
          <button key={i} role="listitem" className={`choice${tried.includes(i) ? (o.correct ? ' right' : ' wrong') : ''}`} onClick={() => pick(i)} disabled={solved && !o.correct}>
            <span><RichText text={pickText(o.text, level)} /></span>
          </button>
        ))}
      </div>
    </StepFrame>
  );
}

// ---------------------------------------------------------------- moves (tactics, short plans)

export function MovesView({ step, level, onDone, onMistake, onSolutionShown, footer }: StepProps<MovesStep>) {
  const [pos, setPos] = useState(() => loadPosition(step.fen));
  const [last, setLast] = useState<Move | null>(null);
  const [plyIdx, setPlyIdx] = useState(0);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [hintIdx, setHintIdx] = useState(0);
  const [marks, setMarks] = useState<BoardMarks | undefined>(step.marks);
  const learner = turnOf(step.fen);
  const done = plyIdx >= step.line.length;
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const onMove = async (from: string, to: string, promotion?: Promo) => {
    if (done || busy) return;
    const ply = step.line[plyIdx];
    const next = loadPosition(pos.fen());
    let move: Move;
    try { move = next.move({ from, to, promotion }); } catch { return; }
    const verdict = judgeMove(ply, move, next);
    if (!verdict.ok) {
      onMistake();
      setPos(next); setLast(move); setBusy(true);
      setFeedback({ kind: 'error', text: pickText(verdict.feedback, level) || 'זה לא המהלך שחיפשנו. נסה שוב!' });
      await sleep(1100);
      if (!alive.current) return;
      setPos(loadPosition(pos.fen())); setLast(last); setBusy(false);
      return;
    }
    setPos(next); setLast(move); setHintIdx(0);
    setMarks(ply.marksAfter);
    const afterText = pickText(ply.after, level);
    if (ply.reply) {
      setBusy(true);
      if (afterText) setFeedback({ kind: 'ok', text: afterText });
      await sleep(afterText ? 1400 : 700);
      if (!alive.current) return;
      const r = playSan(next, ply.reply);
      setPos(r.pos); setLast(r.move); setBusy(false);
      const replyText = pickText(ply.afterReply, level);
      if (replyText) setFeedback({ kind: 'info', text: replyText });
      else if (!afterText) setFeedback(null);
    } else if (afterText) setFeedback({ kind: 'ok', text: afterText });
    const n = plyIdx + 1;
    setPlyIdx(n);
    if (n >= step.line.length) {
      setFeedback({ kind: 'ok', text: [afterText, pickText(step.success, level)].filter(Boolean).join(' ') });
      onDone();
    }
  };

  const hint = () => {
    const ply = step.line[plyIdx];
    const hints = ply.hints ?? [];
    if (hintIdx < hints.length) { setFeedback({ kind: 'info', text: '💡 ' + pickText(hints[hintIdx], level) }); setHintIdx(hintIdx + 1); return; }
    // last resort: show the move
    const target = ply.accept?.[0];
    if (!target) return;
    const m = loadPosition(pos.fen()).move(target);
    onSolutionShown();
    setMarks({ arrows: [{ from: m.from, to: m.to, color: 'green' }] });
    setFeedback({ kind: 'info', text: `הפתרון: {${m.color}:${stripSan(m.san)}}. עכשיו בצע אותו.` });
  };

  const prompt = pickText(step.prompt, level);
  return (
    <StepFrame level={level} title={step.title} text={prompt} feedback={feedback} footer={footer}
      board={{
        fen: pos.fen(), turnColor: turnOf(pos.fen()), orientation: step.orientation ?? learner,
        movable: done || busy ? 'none' : learner, dests: dests(pos), lastMove: lastMoveOf(last), check: pos.inCheck(), marks,
        isPromotion: (f, t) => pos.moves({ verbose: true }).some(m => m.from === f && m.to === t && !!m.promotion),
        onMove,
      }}>
      {step.line.length > 1 && <p className="task-hint">מהלך {Math.min(plyIdx + 1, step.line.length)} מתוך {step.line.length}</p>}
      {!done && <button className="btn" onClick={hint} disabled={busy}>💡 רמז</button>}
      {!done && level >= 3 && <MoveInput position={() => loadPosition(pos.fen())} disabled={busy} onMove={m => { void onMove(m.from, m.to, m.promotion as Promo | undefined); }} />}
    </StepFrame>
  );
}

// ---------------------------------------------------------------- collect (mini-game)

export function CollectView({ step, level, onDone, footer }: StepProps<CollectStep>) {
  const [state, setState] = useState<CollectState>(() => collectStart(step));
  const [last, setLast] = useState<[string, string] | undefined>();
  const done = state.remaining.length === 0;
  const pos = useMemo(() => loadPosition(state.fen), [state.fen]);
  useEffect(() => { if (done) onDone(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (from: string, to: string) => {
    const next = collectMove(state, from, to);
    if (next) { setState(next); setLast([from, to]); }
  };
  const emptyTargets = state.remaining.filter(sq => !pos.get(sq as never));
  const pieceTargets = state.remaining.filter(sq => pos.get(sq as never));
  const total = step.targets.length;
  const par = step.par;
  let result = '';
  if (done) result = pickText(step.success, level) + (par ? (state.moves <= par ? ` עשית את זה ב-${state.moves} מהלכים, בדיוק כמו אלוף!` : ` עשית את זה ב-${state.moves} מהלכים. אפשר גם ב-${par}. רוצה לנסות שוב?`) : '');
  return (
    <StepFrame level={level} title={step.title} text={pickText(step.prompt, level)} footer={footer}
      feedback={done ? { kind: 'ok', text: result } : null}
      board={{
        fen: state.fen, turnColor: 'white', orientation: step.orientation, movable: done ? 'none' : 'white',
        dests: collectDests(state), lastMove: last, onMove,
        marks: { stars: emptyTargets, circles: pieceTargets.map(square => ({ square, color: 'yellow' as const })) },
      }}>
      <p className="collect-score" aria-live="polite">⭐ {total - state.remaining.length} / {total} · מהלכים: {state.moves}{par ? ` (אפשר ב-${par})` : ''}</p>
      <button className="btn btn-ghost" onClick={() => { setState(collectStart(step)); setLast(undefined); }}>↺ התחל מחדש</button>
    </StepFrame>
  );
}

// ---------------------------------------------------------------- plan

const VERDICT: Record<PlanStep['options'][number]['verdict'], { label: string; cls: string }> = {
  best: { label: 'התוכנית הטובה ביותר', cls: 'ok' },
  good: { label: 'תוכנית סבירה', cls: 'info' },
  weak: { label: 'תוכנית חלשה', cls: 'warn' },
  bad: { label: 'תוכנית גרועה', cls: 'error' },
};

export function PlanView({ step, level, onDone, onMistake, footer }: StepProps<PlanStep>) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const [shown, setShown] = useState<{ fen: string; last?: [string, string] } | null>(null);
  const playing = useRef(0);
  const start = loadPosition(step.fen);
  const solvedBest = tried.some(i => step.options[i].verdict === 'best');

  const choose = (i: number) => {
    setChosen(i); setShown(null); playing.current++;
    if (!tried.includes(i)) {
      setTried(t => [...t, i]);
      if (step.options[i].verdict === 'best') onDone(); else if (step.options[i].verdict !== 'good') onMistake();
    }
  };
  const showLine = async (line: string[]) => {
    const token = ++playing.current;
    let pos = loadPosition(step.fen);
    setShown({ fen: pos.fen() });
    for (const san of line) {
      await sleep(900);
      if (playing.current !== token) return;
      const r = playSan(pos, san); pos = r.pos;
      setShown({ fen: pos.fen(), last: [r.move.from, r.move.to] });
    }
  };
  const opt = chosen !== null ? step.options[chosen] : null;
  const t = (x: LText) => pickText(x, level);
  const fen = shown?.fen ?? start.fen();
  return (
    <StepFrame level={level} title={step.title} text={t(step.prompt)} footer={footer}
      board={{ fen, turnColor: turnOf(fen), orientation: step.orientation, marks: shown ? undefined : step.marks, lastMove: shown?.last }}>
      <div className="choices">
        {step.options.map((o, i) => (
          <button key={i} className={`choice${chosen === i ? ' selected' : ''}${tried.includes(i) ? ' tried' : ''}`} onClick={() => choose(i)}>
            <span><RichText text={t(o.title)} /></span>
            {tried.includes(i) && <span className={`badge badge-${VERDICT[o.verdict].cls}`}>{VERDICT[o.verdict].label}</span>}
          </button>
        ))}
      </div>
      {opt && (
        <div className={`plan-eval plan-${VERDICT[opt.verdict].cls}`}>
          <strong>{VERDICT[opt.verdict].label}</strong>
          <p><RichText text={t(opt.summary)} /></p>
          {opt.pros.length > 0 && <><h3>יתרונות</h3><ul>{opt.pros.map((x, i) => <li key={i}><RichText text={t(x)} /></li>)}</ul></>}
          {opt.cons.length > 0 && <><h3>חסרונות</h3><ul>{opt.cons.map((x, i) => <li key={i}><RichText text={t(x)} /></li>)}</ul></>}
          {opt.line && <div className="field-row">
            <button className="btn" onClick={() => showLine(opt.line!)}>▶ הצג את התוכנית על הלוח</button>
            {shown && <button className="btn btn-ghost" onClick={() => { playing.current++; setShown(null); }}>חזור לעמדה</button>}
          </div>}
          {!solvedBest && opt.verdict !== 'best' && <p className="muted">נסה לבחור תוכנית אחרת.</p>}
        </div>
      )}
    </StepFrame>
  );
}

// ---------------------------------------------------------------- playout (vs engine)

export function PlayoutView({ step, level, onDone, onMistake, onSolutionShown, footer }: StepProps<PlayoutStep>) {
  const learner = step.fen.split(' ')[1] as 'w' | 'b';
  const [game, setGame] = useState(() => new GameSession({ fen: step.fen }));
  const [, force] = useState(0);
  const [status, setStatus] = useState<GoalStatus>('ongoing');
  const [thinking, setThinking] = useState(false);
  const [marks, setMarks] = useState<BoardMarks | undefined>(step.marks);
  const startDiff = useMemo(() => material(loadPosition(step.fen)).diff, [step.fen]);
  const engine = getEngine();
  const learnerMoves = () => game.history.filter(m => m.color === learner).length;

  const evaluate = (m?: Move) => {
    const st = goalStatus(step.goal, game.position(), { learner, learnerMoves: learnerMoves(), startMaterialDiff: startDiff }, m);
    if (st !== 'ongoing') { setStatus(st); if (st === 'success') onDone(); else onMistake(); }
    return st;
  };

  useEffect(() => {
    if (status !== 'ongoing' || game.turn === learner || game.result().kind !== 'ongoing') return;
    let cancelled = false;
    setThinking(true);
    const moves = game.history.map(m => m.from + m.to + (m.promotion ?? ''));
    chooseEngineMove(engine, step.level ?? level, game.startFen, moves, game.position()).then(async uci => {
      await sleep(400);
      if (cancelled || !uci) return;
      const m = game.play(uciToMove(uci));
      force(x => x + 1);
      evaluate(m ?? undefined);
    }).finally(() => { if (!cancelled) setThinking(false); });
    return () => { cancelled = true; engine.stop(); };
  }, [game, game.length, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = (from: string, to: string, promotion?: Promo) => {
    const m = game.play({ from, to, promotion });
    if (!m) return;
    setMarks(undefined);
    force(x => x + 1);
    evaluate(m);
  };
  const retry = () => { engine.stop(); setGame(new GameSession({ fen: step.fen })); setStatus('ongoing'); setMarks(step.marks); };
  const hint = async () => {
    const res = await engine.search({ startFen: game.startFen, moves: game.history.map(m => m.from + m.to + (m.promotion ?? '')), depth: 14 });
    if (!res.bestmove) return;
    onSolutionShown();
    const mv = uciToMove(res.bestmove);
    setMarks({ arrows: [{ from: mv.from, to: mv.to, color: 'green' }] });
  };

  const goalText = describeGoal(step, learnerMoves());
  const pos = game.position();
  return (
    <StepFrame level={level} title={step.title} text={pickText(step.prompt, level)} footer={footer}
      feedback={status === 'success' ? { kind: 'ok', text: pickText(step.success, level) } : status === 'fail' ? { kind: 'error', text: pickText(step.fail, level) } : null}
      board={{
        fen: game.fen, turnColor: game.turn === 'w' ? 'white' : 'black', orientation: step.orientation ?? (learner === 'w' ? 'white' : 'black'),
        movable: status === 'ongoing' && game.turn === learner && !thinking ? (learner === 'w' ? 'white' : 'black') : 'none',
        dests: game.legalDests(), lastMove: game.lastMove ? [game.lastMove.from, game.lastMove.to] : undefined, check: pos.inCheck(), marks,
        isPromotion: (f, t) => game.isPromotion(f, t), onMove,
      }}>
      <p className="task-hint">{goalText}{thinking && ' · המחשב חושב…'}</p>
      <div className="field-row">
        {status === 'ongoing' && <button className="btn" onClick={hint} disabled={thinking || game.turn !== learner}>💡 רמז</button>}
        {status !== 'success' && <button className="btn" onClick={retry}>↺ נסה שוב מההתחלה</button>}
        <button className="btn btn-ghost" onClick={() => { try { sessionStorage.setItem('chess-academy.play-from', step.fen); } catch { /* ignore */ } window.location.hash = '#/play'; }}>♟ משחק מלא מהעמדה הזו</button>
      </div>
    </StepFrame>
  );
}

function describeGoal(step: PlayoutStep, used: number): string {
  const g = step.goal;
  switch (g.kind) {
    case 'mate': return g.within ? `מטרה: מט בתוך ${g.within} מהלכים (נוצלו ${used}).` : 'מטרה: לתת מט.';
    case 'promote': return 'מטרה: להכתיר רגלי.';
    case 'draw': return 'מטרה: להשיג תיקו.';
    case 'survive': return `מטרה: להחזיק מעמד ${g.moves} מהלכים בלי להפסיד חומר (נוצלו ${used}).`;
    case 'win-material': return `מטרה: לזכות בחומר בתוך ${g.within} מהלכים (נוצלו ${used}).`;
  }
}

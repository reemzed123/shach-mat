/**
 * ניתוח משחק – post-game review of the last game played, or of any PGN.
 * Every move of the chosen side is classified; the key moments are explained in words,
 * and recommendations point to the lessons that train the observed weaknesses.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Color } from 'chess.js';
import { Board } from '../board/Board';
import { RichText } from '../components/RichText';
import { MoveText } from '../components/Notation';
import { useSettings } from '../../app/settings';
import { GameSession } from '../../core/chess/game';
import { useLevel, useProgress } from '../../core/progress/store';
import { getTutorEngine, reviewGame, type GameReview } from '../../core/tutor/review';
import { explainReview } from '../../core/tutor/explain';
import type { Finding, MoveReview, Quality } from '../../core/tutor/classify';
import { loadLastGame, type SavedGame } from '../../core/tutor/lastGame';
import { lessonHref, getLesson } from '../../content/registry';
import { moveRows } from '../../core/chess/notation';

const Q_LABEL: Record<Quality, string> = { best: 'הטוב ביותר', excellent: 'מצוין', good: 'טוב', inaccuracy: 'אי-דיוק', mistake: 'טעות', blunder: 'טעות חמורה' };
const Q_SYMBOL: Partial<Record<Quality, string>> = { best: '★', inaccuracy: '?!', mistake: '?', blunder: '??' };

interface Source { startFen: string; moves: string[]; sides: Color[]; title: string }

export function Review() {
  const [source, setSource] = useState<Source | null>(() => {
    const g = loadLastGame();
    return g ? fromSaved(g) : null;
  });
  const [pgn, setPgn] = useState('');
  const [pgnSide, setPgnSide] = useState<'w' | 'b' | 'both'>('w');
  const [error, setError] = useState('');

  const loadPgn = () => {
    try {
      const g = GameSession.fromPgn(pgn);
      if (!g.length) { setError('לא נמצאו מהלכים ב-PGN.'); return; }
      setSource({ startFen: g.startFen, moves: g.history.map(m => m.from + m.to + (m.promotion ?? '')), sides: pgnSide === 'both' ? ['w', 'b'] : [pgnSide], title: 'משחק שנטען מ-PGN' });
      setError('');
    } catch (e) { setError('לא ניתן לקרוא את ה-PGN: ' + (e as Error).message); }
  };

  return (
    <div className="review-page">
      <h1>ניתוח משחק</h1>
      {source ? <ReviewRun key={source.moves.join(' ') + source.sides.join()} source={source} /> : <p className="muted">עדיין אין משחק לניתוח. שחק משחק מול המחשב, או הדבק משחק בפורמט PGN.</p>}
      <details className="card pgn-box" open={!source}>
        <summary>ניתוח משחק אחר (PGN)</summary>
        <textarea className="input ltr" dir="ltr" rows={5} value={pgn} onChange={e => setPgn(e.target.value)} placeholder='1. e4 e5 2. Nf3 Nc6 ...' aria-label="PGN" />
        <div className="field-row">
          <div className="segmented" role="radiogroup" aria-label="איזה צד לנתח">
            {([['w', 'הלבן'], ['b', 'השחור'], ['both', 'שניהם']] as const).map(([id, name]) => (
              <button key={id} role="radio" aria-checked={pgnSide === id} className={pgnSide === id ? 'selected' : ''} onClick={() => setPgnSide(id)}>{name}</button>
            ))}
          </div>
          <button className="btn btn-primary" onClick={loadPgn} disabled={!pgn.trim()}>נתח</button>
        </div>
        {error && <p className="msg msg-error">{error}</p>}
      </details>
    </div>
  );
}

function fromSaved(g: SavedGame): Source {
  return { startFen: g.startFen, moves: g.moves, sides: [g.color], title: `המשחק האחרון שלך (${g.result})` };
}

function ReviewRun({ source }: { source: Source }) {
  const level = useLevel();
  const settings = useSettings();
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<GameReview | null>(null);
  const [ply, setPly] = useState<number | null>(null);
  const cancelled = useRef(false);
  const recordReview = useProgress(s => s.recordReview);

  useEffect(() => {
    cancelled.current = false;
    reviewGame(getTutorEngine(), source.startFen, source.moves, source.sides, 11, (done, total) => setProgress({ done, total }), () => cancelled.current)
      .then(r => { if (!cancelled.current) { setResult(r); recordReview(); } });
    return () => { cancelled.current = true; getTutorEngine().stop(); };
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps

  const session = useMemo(() => {
    const g = new GameSession({ fen: source.startFen });
    for (const u of source.moves) g.play({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] as never });
    return g;
  }, [source]);

  if (!result) {
    const pct = progress.total ? Math.round(100 * progress.done / progress.total) : 0;
    return (
      <div className="card">
        <p>{source.title}: המורה עובר על המהלכים… ({progress.done}/{progress.total || '?'})</p>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
      </div>
    );
  }

  const byPly = new Map(result.reviews.map(r => [r.ply, r]));
  const key = [...result.reviews].filter(r => r.quality === 'mistake' || r.quality === 'blunder' || r.findings.some(f => f.kind === 'missed-mate' || f.kind === 'missed-material'))
    .sort((a, b) => b.loss - a.loss).slice(0, 6).sort((a, b) => a.ply - b.ply);
  const good = result.reviews.filter(r => (r.quality === 'best' || r.quality === 'excellent') && r.findings.some(f => ['creates-threat', 'wins-material', 'mate'].includes(f.kind))).slice(0, 3);
  const selected = ply !== null ? byPly.get(ply) : undefined;

  // board shows the position BEFORE the selected move, with the played move (red) and the better one (green)
  const viewPly = ply === null ? session.length : ply - 1;
  session.goTo(viewPly);
  const exp = selected ? explainReview(selected, level) : null;
  const marks = selected ? {
    arrows: [
      { from: selected.uci.slice(0, 2), to: selected.uci.slice(2, 4), color: (selected.quality === 'mistake' || selected.quality === 'blunder' ? 'red' : 'blue') as 'red' | 'blue' },
      ...(exp?.marks.arrows ?? []).filter(a => a.color === 'green'),
    ],
    squares: exp?.marks.squares,
  } : undefined;
  const sides = source.sides;

  return (
    <>
      <section className="card review-summary">
        <h2>{source.title}</h2>
        <div className="summary-grid">
          {sides.map(c => (
            <div key={c} className="summary-side">
              <div className="accuracy"><span className="acc-num">{result.accuracy[c]}</span><span className="muted">דיוק {c === 'w' ? 'הלבן' : 'השחור'} (מתוך 100)</span></div>
              <ul className="q-counts">
                {(['best', 'excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as Quality[]).map(q => (
                  <li key={q} className={`q-${q}`}><span>{Q_LABEL[q]}</span><strong>{result.counts[c][q]}</strong></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <Recommendations reviews={result.reviews} />
      </section>

      <div className="study-layout">
        <section className="board-column">
          <Board fen={session.fen} orientation={sides.length === 1 && sides[0] === 'b' ? 'black' : 'white'} turnColor={session.turn === 'w' ? 'white' : 'black'}
            lastMove={session.lastMove ? [session.lastMove.from, session.lastMove.to] : undefined} check={session.inCheck}
            marks={marks} coordinates={settings.coordinates} theme={settings.boardTheme} pieceSet={settings.pieceSet} />
        </section>
        <aside className="side-panel">
          {selected && exp ? (
            <div className={`teacher-note tone-${exp.tone}`}>
              <div className="teacher-head"><strong>מהלך {Math.ceil(selected.ply / 2)}: <MoveText san={selected.san} color={selected.color} /> · {exp.headline}</strong></div>
              {exp.lines.map((l, i) => <p key={i}><RichText text={l} /></p>)}
              {selected.reply && (selected.quality === 'mistake' || selected.quality === 'blunder') && <p className="muted">התשובה החזקה של היריב: <MoveText san={selected.reply.san} color={selected.color === 'w' ? 'b' : 'w'} /></p>}
            </div>
          ) : <p className="muted">לחץ על רגע חשוב או על מהלך ברשימה כדי לראות הסבר.</p>}

          {key.length > 0 && <div className="panel-block">
            <h3 className="panel-title">הרגעים החשובים</h3>
            <ul className="key-moments">{key.map(r => (
              <li key={r.ply}><button className={`moment q-${r.quality}`} onClick={() => setPly(r.ply)} aria-current={ply === r.ply}>
                <span>מהלך {Math.ceil(r.ply / 2)}: <MoveText san={r.san} color={r.color} /></span><span className="badge">{Q_LABEL[r.quality]}</span>
              </button></li>
            ))}</ul>
          </div>}
          {good.length > 0 && <div className="panel-block">
            <h3 className="panel-title">מהלכים יפים</h3>
            <ul className="key-moments">{good.map(r => (
              <li key={r.ply}><button className="moment q-best" onClick={() => setPly(r.ply)}><span>מהלך {Math.ceil(r.ply / 2)}: <MoveText san={r.san} color={r.color} /></span><span className="badge badge-ok">{Q_LABEL[r.quality]}</span></button></li>
            ))}</ul>
          </div>}

          <div className="panel-block grow">
            <h3 className="panel-title">כל המהלכים</h3>
            <div className="move-list-scroll">
              <ol className="move-list">
                {moveRows(session.history.map((m, i) => ({ m, r: byPly.get(i + 1) })), session.startFen.split(' ')[1] as Color, Number(session.startFen.split(' ')[5]) || 1).map(row => (
                  <li key={row.no} className="move-row">
                    <span className="move-no">{row.no}.</span>
                    {[row.white, row.black].map((c, j) => c ? (
                      <button key={j} className={`move-cell${ply === c.ply ? ' active' : ''}${c.m.r ? ` q-${c.m.r.quality}` : ''}`} onClick={() => setPly(c.ply)} disabled={!c.m.r}>
                        <MoveText san={c.m.m.san} color={c.m.m.color} />{c.m.r && Q_SYMBOL[c.m.r.quality] && <span className="q-sym">{Q_SYMBOL[c.m.r.quality]}</span>}
                      </button>
                    ) : <span key={j} className="move-cell empty" />)}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

/** Personal recommendations from the kinds of mistakes made. */
function Recommendations({ reviews }: { reviews: MoveReview[] }) {
  const count = (pred: (f: Finding) => boolean) => reviews.filter(r => r.loss >= 10 && r.findings.some(pred)).length;
  const recs: { text: string; lesson?: string }[] = [];
  const times = (n: number) => (n === 1 ? 'פעם אחת' : n === 2 ? 'פעמיים' : `${n} פעמים`);
  const hanging = count(f => f.kind === 'hanging');
  const threats = count(f => f.kind === 'hanging' && f.cause === 'ignored-threat') + count(f => f.kind === 'allows-mate');
  const forks = count(f => f.kind === 'allows-fork');
  const discovered = count(f => f.kind === 'allows-discovered');
  const missed = count(f => f.kind === 'missed-material' || f.kind === 'missed-mate');
  const positional = count(f => f.kind === 'positional' && f.facts.some(x => x.fact !== 'unclear'));
  if (threats >= 1) recs.push({ text: `${times(threats)} לא שמת לב למה שהיריב מאיים. לפני כל מהלך, שאל: "מה היריב רוצה לעשות?"`, lesson: 'thinking.threats' });
  if (hanging >= 1 && hanging > threats) recs.push({ text: `${times(hanging)} נשאר כלי בלי הגנה. לפני שמזיזים, בודקים: האם הכלי שלי יהיה בטוח במשבצת החדשה?`, lesson: 'thinking.candidates' });
  if (forks >= 1) recs.push({ text: 'היריב יכול היה לעשות מזלג. כדאי לתרגל לזהות מזלגות.', lesson: 'tactics.fork' });
  if (discovered >= 1) recs.push({ text: 'היריב יכול היה לגלות התקפה: כלי שזז וחושף כלי שמאחוריו. כדאי לתרגל את הנושא.', lesson: 'tactics.discovered' });
  if (missed >= 1) recs.push({ text: `${times(missed)} הוחמצה הזדמנות לזכות בחומר או לתת מט. בכל מהלך בדוק: שחים, אכילות ואיומים.`, lesson: 'thinking.candidates' });
  if (positional >= 2) recs.push({ text: 'היו כמה מהלכים שהחלישו את העמדה (רגלים חלשים, מלך במרכז, כלים שלא יצאו). בפתיחה: לפתח כלים ולהצריח מוקדם.' });
  if (!recs.length) recs.push({ text: 'משחק נקי! לא נמצאו טעויות חוזרות. המשך לשחק מול רמה גבוהה יותר.' });
  return (
    <div className="recs">
      <h3>המלצות אישיות</h3>
      <ul>{recs.map((r, i) => {
        const l = r.lesson ? getLesson(r.lesson) : undefined;
        return <li key={i}>{r.text}{l && <> <a href={lessonHref(l.id)}>לשיעור "{l.title}" ←</a></>}</li>;
      })}</ul>
    </div>
  );
}

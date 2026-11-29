/**
 * מבחן כניסה – 12 short questions; the first attempt counts. Recommends a level, which the
 * learner can accept or change.
 */
import { useRef, useState } from 'react';
import { PLACEMENT, placementLevel } from '../../content/placement';
import { StepSwitch } from '../lesson/LessonPlayer';
import { useProgress } from '../../core/progress/store';
import { LEVELS, type LevelId } from '../../core/engine/strength';
import { href } from '../../app/router';

export function PlacementScreen() {
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [results, setResults] = useState<{ level: LevelId; correct: boolean }[]>([]);
  const answered = useRef(false);
  const setLevel = useProgress(s => s.setLevel);
  const [saved, setSaved] = useState(false);

  if (!started) return (
    <div className="page-narrow">
      <h1>מבחן כניסה קצר</h1>
      <section className="card">
        <p>12 שאלות קצרות, מהקלות אל הקשות. לכל שאלה יש ניסיון אחד. זה לא מבחן בבית ספר: לא נורא לטעות, והתוצאה רק עוזרת לבחור את הרמה המתאימה לך.</p>
        <p className="muted">אם שאלה קשה מדי, אפשר לדלג עליה.</p>
        <button className="btn btn-primary btn-large" onClick={() => setStarted(true)}>מתחילים</button>
      </section>
    </div>
  );

  if (i >= PLACEMENT.length) {
    const lvl = placementLevel(results);
    const correct = results.filter(r => r.correct).length;
    return (
      <div className="page-narrow">
        <h1>התוצאה</h1>
        <section className="card completion-card">
          <p>ענית נכון על {correct} מתוך {PLACEMENT.length} שאלות.</p>
          <h2>הרמה המומלצת: {lvl}. {LEVELS[lvl - 1].name} ({LEVELS[lvl - 1].description})</h2>
          {!saved ? (
            <div className="field-row center">
              <button className="btn btn-primary" onClick={() => { setLevel(lvl, true); setSaved(true); }}>קבע את הרמה הזו</button>
              <a className="btn" href={href('home')}>אבחר בעצמי</a>
            </div>
          ) : <p>הרמה נשמרה. <a href={href('home')}>למסך הבית ←</a></p>}
        </section>
      </div>
    );
  }

  const q = PLACEMENT[i];
  const record = (correct: boolean) => {
    if (answered.current) return;
    answered.current = true;
    setResults(r => [...r, { level: q.level, correct }]);
    setTimeout(() => { answered.current = false; setI(x => x + 1); }, correct ? 1200 : 1800);
  };
  const footer = (
    <>
      <span className="step-count">שאלה {i + 1} מתוך {PLACEMENT.length}</span>
      <button className="btn" onClick={() => record(false)}>דלג</button>
    </>
  );
  return (
    <div className="lesson">
      <header className="lesson-head"><h1>מבחן כניסה</h1></header>
      <StepSwitch key={i} step={q.step} level={q.level} footer={footer}
        onDone={() => record(true)} onMistake={() => record(false)} onSolutionShown={() => record(false)} />
    </div>
  );
}

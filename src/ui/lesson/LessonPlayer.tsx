/**
 * Plays a lesson: step navigation, mistakes and stars, progress saving, completion screen.
 * Task steps must be solved before moving on; explanation steps can be read freely.
 */
import { useEffect, useState } from 'react';
import type { Lesson, Step } from '../../core/lessons/types';
import { isTask } from '../../core/lessons/types';
import { starsFor } from '../../core/lessons/runner';
import { useLevel, useProgress } from '../../core/progress/store';
import { lessonHref, courseHref, nextLesson } from '../../content/registry';
import {
  ChoiceView, CollectView, DemoView, ExplainView, MovesView, PlanView, PlayoutView, SquaresView, type StepProps,
} from './StepViews';

export function LessonPlayer({ lesson, startStep = 0 }: { lesson: Lesson; startStep?: number }) {
  const level = useLevel();
  const progress = useProgress();
  const [index, setIndex] = useState(Math.min(startStep, lesson.steps.length - 1));
  const [doneSteps, setDoneSteps] = useState<Set<number>>(new Set());
  const [mistakes, setMistakes] = useState(0);
  const [usedSolution, setUsedSolution] = useState(false);
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0); // remount key for "try the step again"

  useEffect(() => { progress.saveStep(lesson.id, index); }, [index]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo(0, 0); }, [index]);

  const step = lesson.steps[index];
  const canContinue = doneSteps.has(index);
  const last = index === lesson.steps.length - 1;

  const finish = () => {
    const stars = starsFor(mistakes, usedSolution);
    const taskCount = lesson.steps.filter(isTask).length;
    progress.completeLesson(lesson.id, stars, mistakes, lesson.topics, 10 + taskCount * 5 + stars * 5);
    setFinished(true);
  };

  if (finished) return <Completion lesson={lesson} stars={starsFor(mistakes, usedSolution)} mistakes={mistakes} onAgain={() => {
    setFinished(false); setIndex(0); setDoneSteps(new Set()); setMistakes(0); setUsedSolution(false); setAttempt(a => a + 1);
  }} />;

  const footer = (
    <>
      <button className="btn" onClick={() => setIndex(i => i - 1)} disabled={index === 0}>הקודם</button>
      <span className="step-count">{index + 1} / {lesson.steps.length}</span>
      {last
        ? <button className="btn btn-primary" onClick={finish} disabled={!canContinue}>סיום השיעור ✓</button>
        : <button className="btn btn-primary" onClick={() => setIndex(i => i + 1)} disabled={!canContinue}>{isTask(step) && !canContinue ? 'פתור כדי להמשיך' : 'המשך'}</button>}
    </>
  );

  const props: Omit<StepProps<Step>, 'step'> = {
    level,
    footer,
    onDone: () => setDoneSteps(s => new Set(s).add(index)),
    onMistake: () => { setMistakes(m => m + 1); progress.addTopicMistake(lesson.topics); },
    onSolutionShown: () => setUsedSolution(true),
  };

  return (
    <div className="lesson">
      <header className="lesson-head">
        <a className="back-link" href={courseHref(lesson.course)}>→ חזרה לרשימה</a>
        <h1>{lesson.title}</h1>
        <ol className="step-dots" aria-label="התקדמות בשיעור">
          {lesson.steps.map((s, i) => (
            <li key={i} className={`${i === index ? 'current' : ''}${doneSteps.has(i) ? ' done' : ''}${isTask(s) ? ' task' : ''}`}>
              <button onClick={() => (i <= index || doneSteps.has(i - 1)) && setIndex(i)} aria-label={`צעד ${i + 1}`} aria-current={i === index ? 'step' : undefined} />
            </li>
          ))}
        </ol>
      </header>
      <StepSwitch key={`${index}-${attempt}`} step={step} {...props} />
    </div>
  );
}

export function StepSwitch(p: StepProps<Step>) {
  const s = p.step;
  switch (s.type) {
    case 'explain': return <ExplainView {...p} step={s} />;
    case 'demo': return <DemoView {...p} step={s} />;
    case 'squares': return <SquaresView {...p} step={s} />;
    case 'choice': return <ChoiceView {...p} step={s} />;
    case 'moves': return <MovesView {...p} step={s} />;
    case 'collect': return <CollectView {...p} step={s} />;
    case 'plan': return <PlanView {...p} step={s} />;
    case 'playout': return <PlayoutView {...p} step={s} />;
  }
}

function Completion({ lesson, stars, mistakes, onAgain }: { lesson: Lesson; stars: 1 | 2 | 3; mistakes: number; onAgain: () => void }) {
  const next = nextLesson(lesson.id);
  const praise = stars === 3 ? 'מושלם! בלי אף טעות.' : stars === 2 ? 'כל הכבוד! כמעט בלי טעויות.' : 'סיימת! טעויות הן חלק מהלמידה. נסה שוב כדי לקבל עוד כוכבים.';
  return (
    <div className="page-narrow completion">
      <div className="card completion-card">
        <p className="stars" aria-label={`${stars} כוכבים מתוך 3`}>{[1, 2, 3].map(i => <span key={i} className={i <= stars ? 'on' : ''}>★</span>)}</p>
        <h1>סיימת את השיעור "{lesson.title}"</h1>
        <p>{praise}{mistakes > 0 && ` (טעויות: ${mistakes})`}</p>
        <div className="field-row center">
          {next && <a className="btn btn-primary" href={lessonHref(next.id)}>לשיעור הבא: {next.title}</a>}
          <button className="btn" onClick={onAgain}>לתרגל שוב</button>
          <a className="btn" href={courseHref(lesson.course)}>לרשימת השיעורים</a>
        </div>
      </div>
    </div>
  );
}

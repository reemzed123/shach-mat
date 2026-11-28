import type { PieceSymbol } from 'chess.js';
import { getCourse, lessonHref } from '../../content/registry';
import { useProfile } from '../../core/progress/store';
import { useSettings } from '../../app/settings';
import { pieceUrl } from '../board/pieceSets';
import { LEVELS } from '../../core/engine/strength';
import { href } from '../../app/router';

export function CourseScreen({ id }: { id: string }) {
  const course = getCourse(id);
  const profile = useProfile();
  const set = useSettings(s => s.pieceSet);
  if (!course) return <div className="page-narrow"><p>הקורס לא נמצא. <a href={href('home')}>חזרה לבית</a></p></div>;

  return (
    <div className="page-narrow course">
      <a className="back-link" href={href('home')}>→ מסך הבית</a>
      <h1>{course.title}</h1>
      <p className="muted">{course.description}</p>
      <ol className="lesson-path">
        {course.lessons.map((l, i) => {
          const rec = profile.lessons[l.id];
          const fits = profile.level >= l.levels[0] && profile.level <= l.levels[1];
          const prereqMissing = (l.prerequisites ?? []).filter(p => !profile.lessons[p]?.completed);
          const resume = rec && !rec.completed && rec.lastStep > 0;
          return (
            <li key={l.id} className={`lesson-card${rec?.completed ? ' done' : ''}`}>
              <a href={lessonHref(l.id, resume ? rec.lastStep : undefined)}>
                <span className="lesson-num">{rec?.completed ? '✓' : i + 1}</span>
                <img className="lesson-icon" src={pieceUrl(set, l.icon[0] as 'w' | 'b', l.icon[1].toLowerCase() as PieceSymbol)} alt="" />
                <span className="lesson-body">
                  <strong>{l.title}</strong>
                  <span className="muted">{l.summary}</span>
                  <span className="lesson-meta">
                    {rec?.completed && <span className="stars small" aria-label={`${rec.stars} כוכבים`}>{[1, 2, 3].map(s => <span key={s} className={s <= rec.stars ? 'on' : ''}>★</span>)}</span>}
                    {resume && <span className="badge badge-info">המשך מצעד {rec.lastStep + 1}</span>}
                    {!fits && <span className="badge">מתאים לרמות {LEVELS[l.levels[0] - 1].name}–{LEVELS[l.levels[1] - 1].name}</span>}
                    {prereqMissing.length > 0 && !rec?.completed && <span className="badge badge-warn">מומלץ קודם: השיעור הקודם</span>}
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

import type { PieceSymbol } from 'chess.js';
import { href } from '../../app/router';
import { pieceUrl } from '../board/pieceSets';
import { useSettings } from '../../app/settings';
import { COURSES, courseHref, getLesson, lessonHref } from '../../content/registry';
import { todayKey, useProfile, useProgress } from '../../core/progress/store';
import { nextRecommended, rankOf } from '../../core/progress/achievements';
import { LEVELS, type LevelId } from '../../core/engine/strength';

interface Area { id: string; title: string; desc: string; piece: string; to?: string; phase?: string; progress?: string }

export function Home() {
  const set = useSettings(s => s.pieceSet);
  const profile = useProfile();
  const setLevel = useProgress(s => s.setLevel);
  const icon = (code: string) => pieceUrl(set, code[0] as 'w' | 'b', code[1].toLowerCase() as PieceSymbol);

  const last = profile.last && getLesson(profile.last.lessonId);
  const rank = rankOf(profile.points);
  const next = nextRecommended(profile, COURSES);
  const dailyDone = profile.daily.lastDate === todayKey();
  const courseAreas: Area[] = COURSES.map(c => {
    const done = c.lessons.filter(l => profile.lessons[l.id]?.completed).length;
    return { id: c.id, title: c.title, desc: c.description, piece: c.icon, to: courseHref(c.id), progress: `${done}/${c.lessons.length} שיעורים` };
  });
  const areas: Area[] = [
    ...courseAreas,
    { id: 'play', title: 'משחק מול המחשב', desc: 'שש רמות, רמזים והסברים, או משחק חופשי בלי מורה.', piece: 'wK', to: href('play') },
    { id: 'review', title: 'ניתוח משחקים', desc: 'המורה עובר על המשחק שלך: מה היה טוב, איפה הייתה טעות, ומה כדאי לתרגל.', piece: 'bB', to: href('review') },
    { id: 'board', title: 'לוח חופשי', desc: 'לוח לשני שחקנים, עמדות לתרגול חוקים מיוחדים, טעינת FEN ו-PGN.', piece: 'bN', to: href('board') },
  ];

  return (
    <div className="home">
      <section className="hero">
        <h1>ברוכים הבאים לאקדמיית השחמט</h1>
        <p>כאן לומדים לחשוב כמו שחקן שחמט: להבין את העמדה, לזהות איומים ולתכנן קדימה.</p>
      </section>

      <section className={`card level-card${profile.levelChosen ? '' : ' highlight'}`}>
        <h2>{profile.levelChosen ? `הרמה שלך: ${LEVELS[profile.level - 1].name}` : 'באיזו רמה אתה?'}</h2>
        {!profile.levelChosen && <p className="muted">בחר רמה, וההסברים והתרגילים יותאמו אליך. אפשר לשנות בכל זמן. לא בטוח? <a href={href('placement')}>עשה מבחן כניסה קצר (5 דקות)</a>.</p>}
        <div className="level-grid compact" role="radiogroup" aria-label="רמת הלימוד">
          {LEVELS.map(l => (
            <button key={l.id} role="radio" aria-checked={profile.level === l.id} className={`level-option${profile.level === l.id ? ' selected' : ''}`} onClick={() => setLevel(l.id as LevelId)}>
              <span className="level-num">{l.id}</span>
              <span className="level-name">{l.name}</span>
              <span className="level-desc">{l.description}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="today-row">
        <a className="card today-card" href={href('daily')}>
          <span className="today-icon" aria-hidden="true">{dailyDone ? '✅' : '🎯'}</span>
          <span><strong>האתגר היומי</strong><br /><span className="muted">{dailyDone ? `פתרת היום! רצף: ${profile.daily.streak} ימים` : profile.daily.streak > 0 ? `שמור על הרצף: ${profile.daily.streak} ימים` : 'תרגיל אחד בכל יום'}</span></span>
        </a>
        <a className="card today-card" href={href('progress')}>
          <img src={icon(rank.rank.icon)} alt="" className="today-img" />
          <span><strong>דרגה: {rank.rank.name}</strong><br /><span className="muted">{profile.points} נקודות{rank.next ? ` · עוד ${rank.next.min - profile.points} ל${rank.next.name}` : ''}</span></span>
        </a>
        {next && !(last && last.id === next.id) && (
          <a className="card today-card" href={lessonHref(next.id)}>
            <img src={icon(next.icon)} alt="" className="today-img" />
            <span><strong>השיעור הבא</strong><br /><span className="muted">{next.title}</span></span>
          </a>
        )}
      </div>

      {last && profile.last && (
        <a className="card continue-card" href={lessonHref(last.id, profile.last.step)}>
          <img src={icon(last.icon)} alt="" className="area-icon" />
          <span><strong>להמשיך מאיפה שעצרת</strong><br /><span className="muted">{last.title}, צעד {profile.last.step + 1} מתוך {last.steps.length}</span></span>
          <span className="continue-arrow" aria-hidden="true">←</span>
        </a>
      )}

      <ul className="area-grid">
        {areas.map(a => (
          <li key={a.id}>
            {a.to ? (
              <a className="area-card" href={a.to}>
                <img src={icon(a.piece)} alt="" className="area-icon" />
                <h2>{a.title}</h2>
                <p>{a.desc}</p>
                <span className="badge badge-ok">{a.progress ?? 'זמין'}</span>
              </a>
            ) : (
              <div className="area-card disabled" aria-disabled="true">
                <img src={icon(a.piece)} alt="" className="area-icon" />
                <h2>{a.title}</h2>
                <p>{a.desc}</p>
                <span className="badge">בפיתוח · {a.phase}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

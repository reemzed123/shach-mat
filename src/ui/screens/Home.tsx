import type { PieceSymbol } from 'chess.js';
import { href } from '../../app/router';
import { pieceUrl } from '../board/pieceSets';
import { useSettings } from '../../app/settings';
import { COURSES, courseHref, getLesson, lessonHref } from '../../content/registry';
import { useProfile, useProgress } from '../../core/progress/store';
import { LEVELS, type LevelId } from '../../core/engine/strength';

interface Area { id: string; title: string; desc: string; piece: string; to?: string; phase?: string; progress?: string }

export function Home() {
  const set = useSettings(s => s.pieceSet);
  const profile = useProfile();
  const setLevel = useProgress(s => s.setLevel);
  const icon = (code: string) => pieceUrl(set, code[0] as 'w' | 'b', code[1].toLowerCase() as PieceSymbol);

  const last = profile.last && getLesson(profile.last.lessonId);
  const courseAreas: Area[] = COURSES.map(c => {
    const done = c.lessons.filter(l => profile.lessons[l.id]?.completed).length;
    return { id: c.id, title: c.title, desc: c.description, piece: c.icon, to: courseHref(c.id), progress: `${done}/${c.lessons.length} שיעורים` };
  });
  const areas: Area[] = [
    ...courseAreas,
    { id: 'play', title: 'משחק מול המחשב', desc: 'שש רמות, רמזים והסברים, או משחק חופשי בלי מורה.', piece: 'wK', to: href('play') },
    { id: 'review', title: 'ניתוח משחקים', desc: 'המורה עובר על המשחק שלך: מה היה טוב, איפה הייתה טעות, ומה כדאי לתרגל.', piece: 'bB', to: href('review') },
    { id: 'scenarios', title: 'תרחישים ועמדות', desc: 'התקפה, הגנה, ניצול יתרון והצלת עמדה קשה, מתוך עמדות אמיתיות.', piece: 'wR', phase: 'שלב 5' },
    { id: 'openings', title: 'פתיחות', desc: 'הרעיונות שמאחורי המהלכים. מתחילים בפתיחה האיטלקית.', piece: 'wQ', phase: 'שלב 5' },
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
        {!profile.levelChosen && <p className="muted">בחר רמה, וההסברים והתרגילים יותאמו אליך. אפשר לשנות בכל זמן.</p>}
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

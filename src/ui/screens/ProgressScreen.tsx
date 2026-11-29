import { useState } from 'react';
import type { PieceSymbol } from 'chess.js';
import { COURSES, courseHref, lessonHref } from '../../content/registry';
import { useProfile, useProgress } from '../../core/progress/store';
import { ACHIEVEMENTS, TOPIC_NAME, lessonsForTopic, nextRecommended, rankOf, weakTopics } from '../../core/progress/achievements';
import { LEVELS } from '../../core/engine/strength';
import { pieceUrl } from '../board/pieceSets';
import { useSettings } from '../../app/settings';

export function ProgressScreen() {
  const p = useProfile();
  const store = useProgress();
  const set = useSettings(s => s.pieceSet);
  const [newName, setNewName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const r = rankOf(p.points);
  const icon = (code: string) => pieceUrl(set, code[0] as 'w' | 'b', code[1].toLowerCase() as PieceSymbol);
  const weak = weakTopics(p);
  const next = nextRecommended(p, COURSES);
  const earned = ACHIEVEMENTS.filter(a => p.achievements[a.id]);

  return (
    <div className="page-narrow progress-page">
      <h1>ההתקדמות של {p.name}</h1>

      <section className="card rank-card">
        <img src={icon(r.rank.icon)} alt="" className="rank-icon" />
        <div className="rank-body">
          <p className="rank-name">דרגה: <strong>{r.rank.name}</strong> · {p.points} נקודות</p>
          {r.next ? <>
            <div className="progress" role="progressbar" aria-valuenow={Math.round(r.progress * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.round(r.progress * 100)}%` }} /></div>
            <p className="muted">עוד {r.next.min - p.points} נקודות לדרגת {r.next.name}</p>
          </> : <p className="muted">הגעת לדרגה הגבוהה ביותר!</p>}
          <p className="muted">רמת לימוד: {LEVELS[p.level - 1].name}{p.placementLevel ? ` (לפי מבחן הכניסה: ${LEVELS[p.placementLevel - 1].name})` : ''}</p>
        </div>
      </section>

      <section className="card">
        <h2>מה ללמוד עכשיו?</h2>
        {next ? <p>השיעור הבא שמומלץ לך: <a href={lessonHref(next.id)}><strong>{next.title}</strong></a> · {next.summary}</p> : <p>סיימת את כל השיעורים שמתאימים לרמה שלך! אפשר לעלות רמה, או לתרגל במשחק מול המחשב.</p>}
        {weak.length > 0 && <>
          <h3>נושאים שכדאי לחזק</h3>
          <ul className="weak-list">
            {weak.map(w => {
              const ls = lessonsForTopic(p, COURSES, w.topic);
              return <li key={w.topic}><strong>{TOPIC_NAME[w.topic]}</strong> ({w.mistakes} טעויות בתרגילים){ls.length > 0 && <> · לתרגול: {ls.map((l, i) => <span key={l.id}>{i > 0 && ', '}<a href={lessonHref(l.id)}>{l.title}</a></span>)}</>}</li>;
            })}
          </ul>
        </>}
      </section>

      <section className="card">
        <h2>קורסים</h2>
        <ul className="course-progress">
          {COURSES.map(c => {
            const n = c.lessons.filter(l => p.lessons[l.id]?.completed).length;
            const stars = c.lessons.reduce((s, l) => s + (p.lessons[l.id]?.stars ?? 0), 0);
            return (
              <li key={c.id}><a href={courseHref(c.id)}>
                <span className="cp-title">{c.title}</span>
                <span className="cp-bar"><span style={{ width: `${(100 * n) / c.lessons.length}%` }} /></span>
                <span className="cp-num">{n}/{c.lessons.length} · ★ {stars}</span>
              </a></li>
            );
          })}
        </ul>
      </section>

      <section className="card stats">
        <h2>משחקים ואתגרים</h2>
        <ul className="stat-list">
          <li><strong>{p.games.played}</strong><span>משחקים</span></li>
          <li><strong>{p.games.won}</strong><span>ניצחונות</span></li>
          <li><strong>{p.games.drawn}</strong><span>תיקו</span></li>
          <li><strong>{p.daily.streak}</strong><span>ימי אתגר ברצף</span></li>
          <li><strong>{p.reviews}</strong><span>משחקים שנותחו</span></li>
        </ul>
      </section>

      <section className="card">
        <h2>הישגים ({earned.length}/{ACHIEVEMENTS.length})</h2>
        <ul className="achievements">
          {ACHIEVEMENTS.map(a => (
            <li key={a.id} className={p.achievements[a.id] ? 'earned' : 'locked'}>
              <span className="ach-icon" aria-hidden="true">{a.icon}</span>
              <span><strong>{a.title}</strong><br /><span className="muted">{a.description}</span></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>לומדים במכשיר הזה</h2>
        <p className="muted">כל לומד שומר התקדמות משלו. הכול נשמר רק במכשיר הזה.</p>
        <ul className="profiles">
          {Object.values(store.profiles).map(pr => (
            <li key={pr.id} className={pr.id === store.activeId ? 'active' : ''}>
              <span><strong>{pr.name}</strong> · {rankOf(pr.points).rank.name} · {pr.points} נקודות</span>
              {pr.id === store.activeId ? <span className="badge badge-ok">פעיל</span> : <button className="btn" onClick={() => store.switchProfile(pr.id)}>עבור ללומד הזה</button>}
              {Object.keys(store.profiles).length > 1 && (confirmDelete === pr.id
                ? <span className="field-row"><button className="btn btn-danger" onClick={() => { store.deleteProfile(pr.id); setConfirmDelete(null); }}>כן, למחוק</button><button className="btn" onClick={() => setConfirmDelete(null)}>ביטול</button></span>
                : <button className="btn btn-ghost" onClick={() => setConfirmDelete(pr.id)} aria-label={`מחק את ${pr.name}`}>מחק</button>)}
            </li>
          ))}
        </ul>
        <div className="field-row">
          <input id="new-profile" className="input" value={newName} onChange={e => setNewName(e.target.value)} placeholder="שם של לומד חדש" aria-label="שם של לומד חדש" />
          <button className="btn btn-primary" onClick={() => { store.addProfile(newName); setNewName(''); }} disabled={!newName.trim()}>הוסף לומד</button>
        </div>
      </section>
    </div>
  );
}

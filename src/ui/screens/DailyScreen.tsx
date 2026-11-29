import { COURSES } from '../../content/registry';
import { dailyChallenge } from '../../core/progress/achievements';
import { todayKey, useProfile } from '../../core/progress/store';
import { LessonPlayer } from '../lesson/LessonPlayer';

export function DailyScreen() {
  const p = useProfile();
  const today = todayKey();
  const lesson = dailyChallenge(COURSES, p.level, today);
  if (!lesson) return <div className="page-narrow"><p>אין אתגר זמין לרמה הזו.</p></div>;
  return (
    <>
      {p.daily.lastDate === today && <p className="msg msg-ok page-narrow">כבר פתרת את האתגר של היום. אפשר לפתור אותו שוב לתרגול, ומחר יחכה אתגר חדש.</p>}
      <LessonPlayer key={lesson.id + p.level} lesson={lesson} />
    </>
  );
}

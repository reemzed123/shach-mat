/** Watches the active profile, records newly earned achievements and announces them. */
import { useEffect, useState } from 'react';
import { COURSES } from '../../content/registry';
import { useProfile, useProgress } from '../../core/progress/store';
import { newlyEarned, type Achievement } from '../../core/progress/achievements';

export function AchievementToasts() {
  const profile = useProfile();
  const unlock = useProgress(s => s.unlock);
  const [toasts, setToasts] = useState<Achievement[]>([]);
  useEffect(() => {
    const fresh = newlyEarned(profile, COURSES);
    if (!fresh.length) return;
    unlock(fresh.map(a => a.id));
    setToasts(t => [...t, ...fresh]);
  }, [profile, unlock]);
  // each toast stays 5 seconds
  useEffect(() => {
    if (!toasts.length) return;
    const timer = setTimeout(() => setToasts(t => t.slice(1)), 5000);
    return () => clearTimeout(timer);
  }, [toasts]);
  if (!toasts.length) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map(a => (
        <div key={a.id} className="toast"><span className="ach-icon" aria-hidden="true">{a.icon}</span><span><strong>הישג חדש: {a.title}</strong><br />{a.description}</span></div>
      ))}
    </div>
  );
}

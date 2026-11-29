/** Shows why a requested reading did not happen (no Hebrew voice, blocked, …). */
import { useEffect } from 'react';
import { useSpeechNotice } from '../../platform/speech';

export function SpeechNotice() {
  const { message, at, set } = useSpeechNotice();
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => set(null), 7000);
    return () => clearTimeout(t);
  }, [message, at, set]);
  if (!message) return null;
  return (
    <div className="toasts" role="status" aria-live="polite">
      <div className="toast toast-info">
        <span className="ach-icon" aria-hidden="true">🔇</span>
        <span>{message}<br /><a href="#/settings" onClick={() => set(null)}>לבדיקת ההקראה בהגדרות</a></span>
        <button className="btn btn-ghost icon-btn" onClick={() => set(null)} aria-label="סגור">✕</button>
      </div>
    </div>
  );
}

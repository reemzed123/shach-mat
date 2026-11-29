import { useEffect, useState } from 'react';
import { useSettings, type BoardTheme, type ColorScheme } from '../../app/settings';
import { SPEAK_MESSAGE, getHebrewVoices, speak, speechSupported, type VoiceInfo } from '../../platform/speech';
import { Board } from '../board/Board';
import { PIECE_SETS, pieceUrl } from '../board/pieceSets';
import { exportProgress, useProgress } from '../../core/progress/store';

const THEMES: { id: BoardTheme; name: string }[] = [
  { id: 'classic', name: 'עץ קלאסי' },
  { id: 'green', name: 'ירוק' },
  { id: 'blue', name: 'כחול' },
  { id: 'contrast', name: 'ניגודיות גבוהה' },
];
const PREVIEW_FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

export function Settings() {
  const s = useSettings();
  const [voice, setVoice] = useState<VoiceInfo | null>(null);
  const [speechMsg, setSpeechMsg] = useState('');
  useEffect(() => { getHebrewVoices().then(setVoice); }, []);
  const importProfiles = useProgress(st => st.importProfiles);
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [backupText, setBackupText] = useState('');
  const download = () => {
    const blob = new Blob([exportProgress()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `chess-academy-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setBackupText(exportProgress());
    setBackupMsg({ ok: true, text: 'קובץ הגיבוי נוצר. אם ההורדה לא התחילה, אפשר להעתיק את הטקסט שמופיע למטה ולשמור אותו.' });
  };
  const restore = (text: string) => {
    try { setBackupMsg(importProfiles(JSON.parse(text)) ? { ok: true, text: 'הגיבוי שוחזר.' } : { ok: false, text: 'הקובץ אינו גיבוי של אקדמיית השחמט.' }); }
    catch { setBackupMsg({ ok: false, text: 'לא ניתן לקרוא את הקובץ.' }); }
  };

  const testVoice = async () => {
    setSpeechMsg('');
    const r = await speak('שלום! אני המורה שלך לשחמט. בוא נלמד יחד איך זז הפרש.', s.speechRate, { quiet: true });
    setSpeechMsg(r === 'ok' ? '' : SPEAK_MESSAGE[r]);
    setVoice(await getHebrewVoices());
  };

  return (
    <div className="settings page-narrow">
      <h1>הגדרות</h1>

      <section className="card">
        <h2>ערכת צבעים ללוח</h2>
        <div className="theme-grid" role="radiogroup" aria-label="ערכת צבעים ללוח">
          {THEMES.map(t => (
            <button key={t.id} role="radio" aria-checked={s.boardTheme === t.id} className={`theme-option${s.boardTheme === t.id ? ' selected' : ''}`} onClick={() => s.set({ boardTheme: t.id })}>
              <div className="theme-preview"><Board fen={PREVIEW_FEN} turnColor="black" theme={t.id} pieceSet={s.pieceSet} coordinates={false} /></div>
              <span>{t.name}</span>
            </button>
          ))}
        </div>
        <h2 className="sub-title">עיצוב הכלים</h2>
        <div className="pieceset-grid" role="radiogroup" aria-label="עיצוב הכלים">
          {PIECE_SETS.map(p => (
            <button key={p.id} role="radio" aria-checked={s.pieceSet === p.id} className={`pieceset-option${s.pieceSet === p.id ? ' selected' : ''}`} onClick={() => s.set({ pieceSet: p.id })}>
              <span className="pieceset-row">
                {(['k', 'q', 'n'] as const).map(r => <img key={r} src={pieceUrl(p.id, 'w', r)} alt="" />)}
                {(['k', 'q', 'n'] as const).map(r => <img key={'b' + r} src={pieceUrl(p.id, 'b', r)} alt="" />)}
              </span>
              <span>{p.name}</span>
            </button>
          ))}
        </div>
        <label className="toggle">
          <input type="checkbox" checked={s.coordinates} onChange={e => s.set({ coordinates: e.target.checked })} />
          הצג אותיות ומספרים סביב הלוח (א–ח, 1–8)
        </label>
      </section>

      <section className="card">
        <h2>מראה</h2>
        <div className="segmented" role="radiogroup" aria-label="מצב תצוגה">
          {([['system', 'לפי המכשיר'], ['light', 'בהיר'], ['dark', 'כהה']] as [ColorScheme, string][]).map(([id, name]) => (
            <button key={id} role="radio" aria-checked={s.colorScheme === id} className={s.colorScheme === id ? 'selected' : ''} onClick={() => s.set({ colorScheme: id })}>{name}</button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>צלילים</h2>
        <label className="toggle">
          <input type="checkbox" checked={s.sound} onChange={e => s.set({ sound: e.target.checked })} />
          צליל כשמזיזים כלי, וצליל הצלחה בתרגילים
        </label>
      </section>

      <section className="card">
        <h2>גיבוי ההתקדמות</h2>
        <p className="muted">ההתקדמות נשמרת רק במכשיר הזה. כדי להעביר אותה למכשיר אחר, או לשמור עותק, צור קובץ גיבוי.</p>
        <div className="field-row">
          <button className="btn" onClick={download}>צור קובץ גיבוי</button>
          <label className="btn">שחזר מקובץ<input type="file" accept="application/json,.json" hidden onChange={e => { const f = e.target.files?.[0]; if (f) f.text().then(restore); }} /></label>
        </div>
        {backupMsg && <p className={`msg ${backupMsg.ok ? 'msg-ok' : 'msg-error'}`}>{backupMsg.text}</p>}
        {backupText && <textarea className="input ltr" dir="ltr" rows={3} readOnly value={backupText} aria-label="תוכן הגיבוי" onFocus={e => e.currentTarget.select()} />}
      </section>

      <section className="card">
        <h2>הקראה קולית</h2>
        {!speechSupported() ? (
          <p className="muted">הדפדפן הזה אינו תומך בהקראה. ההסברים יוצגו כטקסט.</p>
        ) : (
          <>
            <label className="toggle">
              <input type="checkbox" checked={s.speech} onChange={e => s.set({ speech: e.target.checked })} />
              הקרא את ההסברים בקול (מומלץ לילדים צעירים)
            </label>
            <label className="field-label" htmlFor="rate">מהירות הקראה</label>
            <input id="rate" type="range" min={0.6} max={1.2} step={0.05} value={s.speechRate} onChange={e => s.set({ speechRate: Number(e.target.value) })} />
            <p className="muted">
              {voice === null ? 'בודק קולות זמינים…' : voice.available
                ? `נמצא קול בעברית: ${voice.voice!.name}${voice.voice!.localService ? ' (פועל גם ללא אינטרנט)' : ' (ייתכן שדורש אינטרנט)'}`
                : 'לא נמצא קול בעברית במכשיר הזה.'}
            </p>
            <button className="btn" onClick={testVoice}>השמע דוגמה</button>
            {voice && (
              <details className="voice-diag">
                <summary>פרטים טכניים: הקולות שנמצאו במכשיר ({voice.all.length})</summary>
                {voice.all.length === 0 ? <p className="muted">הדפדפן לא החזיר אף קול.</p> : (
                  <ul dir="ltr">{voice.all.map(v => <li key={v.voiceURI}>{v.name} · {v.lang}{v.localService ? ' · offline' : ''}{voice.voices.includes(v) ? ' ✓ Hebrew' : ''}</li>)}</ul>
                )}
              </details>
            )}
            {speechMsg && <p className="msg msg-error">{speechMsg}</p>}
          </>
        )}
      </section>
    </div>
  );
}

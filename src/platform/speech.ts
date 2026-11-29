/**
 * Hebrew text-to-speech via the browser's Web Speech API (free, on-device or OS-provided).
 * Availability of a Hebrew voice depends on the OS/browser. Every failure is reported
 * (never silent) so the learner knows why nothing was heard.
 */
import { create } from 'zustand';

export interface VoiceInfo { available: boolean; voice?: SpeechSynthesisVoice; voices: SpeechSynthesisVoice[]; all: SpeechSynthesisVoice[] }

export type SpeakResult = 'ok' | 'unsupported' | 'no-voice' | 'blocked' | 'failed';

export const SPEAK_MESSAGE: Record<Exclude<SpeakResult, 'ok'>, string> = {
  unsupported: 'הדפדפן הזה אינו תומך בהקראה. ההסברים מוצגים כטקסט.',
  'no-voice': 'לא נמצא במכשיר קול בעברית, ולכן אין הקראה. אפשר להוסיף קול עברי בהגדרות ההקראה של מערכת ההפעלה.',
  blocked: 'הדפדפן חוסם הקראה בחלון הזה. ייתכן שזה בגלל התצוגה המקדימה: באתר הרגיל ההקראה אמורה לעבוד.',
  failed: 'ההקראה לא התחילה. נסה שוב, או בדוק בהגדרות שיש במכשיר קול בעברית.',
};

/** Last speech problem, shown to the user as a short notice. */
export const useSpeechNotice = create<{ message: string | null; at: number; set: (m: string | null) => void }>(set => ({
  message: null, at: 0, set: message => set({ message, at: Date.now() }),
}));

const isHebrew = (v: SpeechSynthesisVoice) => /^(he|iw)([-_]|$)/i.test(v.lang) || /hebrew|עברית/i.test(v.name);

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

/** Resolves the available voices (they load asynchronously in some browsers). */
export function getHebrewVoices(timeoutMs = 1500): Promise<VoiceInfo> {
  if (!speechSupported()) return Promise.resolve({ available: false, voices: [], all: [] });
  const pick = (): VoiceInfo => {
    const all = speechSynthesis.getVoices();
    const voices = all.filter(isHebrew);
    const voice = voices.find(v => v.localService) ?? voices[0]; // prefer offline-capable voices
    return { available: !!voice, voice, voices, all };
  };
  const now = pick();
  if (now.all.length) return Promise.resolve(now);
  return new Promise(resolve => {
    const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); clearTimeout(t); resolve(pick()); };
    const t = setTimeout(done, timeoutMs);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

/**
 * Speaks Hebrew text and reports the outcome. When no Hebrew voice is listed, it still tries
 * with lang "he-IL" – some systems speak Hebrew without listing the voice.
 */
export async function speak(text: string, rate = 0.9, opts: { quiet?: boolean } = {}): Promise<SpeakResult> {
  const report = (r: SpeakResult) => { if (r !== 'ok' && !opts.quiet) useSpeechNotice.getState().set(SPEAK_MESSAGE[r]); return r; };
  if (!speechSupported()) return report('unsupported');
  const info = await getHebrewVoices();
  if (speechSynthesis.speaking || speechSynthesis.pending) {
    speechSynthesis.cancel();
    await wait(80); // Chrome drops an utterance queued right after cancel()
  }
  const u = new SpeechSynthesisUtterance(text);
  if (info.voice) u.voice = info.voice;
  u.lang = info.voice?.lang ?? 'he-IL';
  u.rate = rate;
  const result = await new Promise<SpeakResult>(resolve => {
    let settled = false;
    const finish = (r: SpeakResult) => { if (!settled) { settled = true; resolve(r); } };
    u.onstart = () => finish('ok');
    u.onerror = e => {
      const err = (e as SpeechSynthesisErrorEvent).error;
      finish(err === 'not-allowed' ? 'blocked' : err === 'canceled' || err === 'interrupted' ? 'ok' : info.voice ? 'failed' : 'no-voice');
    };
    // some engines never fire onstart when they cannot speak
    setTimeout(() => finish(speechSynthesis.speaking ? 'ok' : info.voice ? 'failed' : 'no-voice'), 2500);
    try { speechSynthesis.speak(u); } catch { finish('blocked'); }
  });
  return report(result);
}

export function stopSpeaking() {
  if (speechSupported()) speechSynthesis.cancel();
}

export const isSpeaking = () => speechSupported() && speechSynthesis.speaking;

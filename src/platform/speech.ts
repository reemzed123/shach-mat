/**
 * Hebrew text-to-speech via the browser's Web Speech API (free, on-device or OS-provided).
 * Availability of a Hebrew voice depends on the OS/browser – we detect it and degrade to text only.
 */
export interface VoiceInfo { available: boolean; voice?: SpeechSynthesisVoice; voices: SpeechSynthesisVoice[] }

const isHebrew = (v: SpeechSynthesisVoice) => /^(he|iw)([-_]|$)/i.test(v.lang);

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
}

/** Resolves the Hebrew voices (voices load asynchronously in some browsers). */
export function getHebrewVoices(timeoutMs = 1500): Promise<VoiceInfo> {
  if (!speechSupported()) return Promise.resolve({ available: false, voices: [] });
  const pick = (): VoiceInfo => {
    const voices = speechSynthesis.getVoices().filter(isHebrew);
    // prefer local (offline-capable) voices
    const voice = voices.find(v => v.localService) ?? voices[0];
    return { available: !!voice, voice, voices };
  };
  const now = pick();
  if (now.voices.length || speechSynthesis.getVoices().length) return Promise.resolve(now);
  return new Promise(resolve => {
    const done = () => { speechSynthesis.removeEventListener('voiceschanged', done); clearTimeout(t); resolve(pick()); };
    const t = setTimeout(done, timeoutMs);
    speechSynthesis.addEventListener('voiceschanged', done);
  });
}

let current: SpeechSynthesisUtterance | null = null;

/** Speaks Hebrew text. Returns false if no Hebrew voice exists (caller keeps showing the text). */
export async function speak(text: string, rate = 0.9): Promise<boolean> {
  const info = await getHebrewVoices();
  if (!info.available || !info.voice) return false;
  stopSpeaking();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = info.voice;
  u.lang = info.voice.lang;
  u.rate = rate;
  current = u;
  speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (speechSupported()) speechSynthesis.cancel();
  current = null;
}

export const isSpeaking = () => current !== null && speechSupported() && speechSynthesis.speaking;

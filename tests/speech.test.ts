/** speak() with a simulated Web Speech API: every outcome is reported, never silent. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Behaviour = 'start' | 'silent' | 'not-allowed';
let behaviour: Behaviour = 'start';
let voices: { name: string; lang: string; localService: boolean; voiceURI: string }[] = [];
const calls: string[] = [];
let speaking = false;

beforeEach(() => {
  calls.length = 0; speaking = false;
  const synth = {
    getVoices: () => voices,
    addEventListener: () => undefined, removeEventListener: () => undefined,
    get speaking() { return speaking; }, pending: false,
    cancel: () => { calls.push('cancel'); speaking = false; },
    speak: (u: { onstart?: () => void; onerror?: (e: unknown) => void; lang: string; voice?: { name: string } }) => {
      calls.push(`speak:${u.lang}:${u.voice?.name ?? '-'}`);
      if (behaviour === 'start') setTimeout(() => { speaking = true; u.onstart?.(); }, 5);
      if (behaviour === 'not-allowed') setTimeout(() => u.onerror?.({ error: 'not-allowed' }), 5);
    },
  };
  vi.stubGlobal('window', { speechSynthesis: synth, SpeechSynthesisUtterance: class {} });
  vi.stubGlobal('speechSynthesis', synth);
  vi.stubGlobal('SpeechSynthesisUtterance', class { lang = ''; rate = 1; voice?: unknown; onstart?: () => void; onerror?: (e: unknown) => void; constructor(public text: string) {} });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

describe('speak()', () => {
  it('uses the Hebrew voice and reports ok', async () => {
    voices = [{ name: 'Asaf', lang: 'he-IL', localService: true, voiceURI: 'a' }, { name: 'David', lang: 'en-US', localService: true, voiceURI: 'b' }];
    behaviour = 'start';
    const { speak } = await import('../src/platform/speech');
    expect(await speak('שלום')).toBe('ok');
    expect(calls).toEqual(['speak:he-IL:Asaf']);
  });
  it('with no Hebrew voice it still tries he-IL, and reports no-voice when nothing is heard', async () => {
    voices = [{ name: 'David', lang: 'en-US', localService: true, voiceURI: 'b' }];
    behaviour = 'silent';
    const { speak, useSpeechNotice } = await import('../src/platform/speech');
    expect(await speak('שלום')).toBe('no-voice');
    expect(calls).toEqual(['speak:he-IL:-']);
    expect(useSpeechNotice.getState().message).toContain('קול בעברית');
  }, 5000);
  it('reports a blocked browser', async () => {
    voices = [{ name: 'Asaf', lang: 'he-IL', localService: true, voiceURI: 'a' }];
    behaviour = 'not-allowed';
    const { speak, useSpeechNotice } = await import('../src/platform/speech');
    expect(await speak('שלום')).toBe('blocked');
    expect(useSpeechNotice.getState().message).toContain('חוסם');
  });
  it('quiet mode does not show a notice', async () => {
    voices = [];
    behaviour = 'silent';
    const { speak, useSpeechNotice } = await import('../src/platform/speech');
    expect(await speak('שלום', 0.9, { quiet: true })).toBe('no-voice');
    expect(useSpeechNotice.getState().message).toBeNull();
  }, 5000);
  it('waits after cancel() before speaking again (Chrome bug)', async () => {
    voices = [{ name: 'Asaf', lang: 'he-IL', localService: true, voiceURI: 'a' }];
    behaviour = 'start';
    speaking = true;
    const { speak } = await import('../src/platform/speech');
    expect(await speak('שוב')).toBe('ok');
    expect(calls).toEqual(['cancel', 'speak:he-IL:Asaf']);
  });
});

/**
 * Short UI sounds synthesised with the Web Audio API – no audio files, works offline.
 * Browsers only allow sound after the user has interacted with the page.
 */
export type SoundName = 'move' | 'capture' | 'check' | 'success' | 'error';

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch { return null; }
}

/** A short filtered noise burst – sounds like a piece set down on a wooden board. */
function knock(c: AudioContext, at: number, freq: number, gain: number) {
  const len = Math.floor(c.sampleRate * 0.06);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = c.createBufferSource(); src.buffer = buf;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  const g = c.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(c.destination);
  src.start(at);
}

function tone(c: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(c.destination);
  o.start(at); o.stop(at + dur + 0.02);
}

export function playSound(name: SoundName) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + 0.005;
  switch (name) {
    case 'move': knock(c, t, 900, 0.9); break;
    case 'capture': knock(c, t, 600, 1); knock(c, t + 0.07, 420, 0.8); break;
    case 'check': knock(c, t, 900, 0.8); tone(c, t + 0.02, 880, 0.18, 0.12, 'triangle'); break;
    case 'success': [523, 659, 784].forEach((f, i) => tone(c, t + i * 0.09, f, 0.22, 0.12, 'triangle')); break;
    case 'error': tone(c, t, 220, 0.25, 0.1, 'sine'); break;
  }
}

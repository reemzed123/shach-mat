import { sanToSpeech, squareHe } from './hebrew';
/** Converts content markup to speakable Hebrew text. */
export function richTextToSpeech(text: string): string {
  return text
    .replace(/\{[wb]:([^}]+)\}/g, (_, san) => sanToSpeech(san))
    .replace(/\{([a-h][1-8])\}/g, (_, sq) => squareHe(sq))
    .replace(/\*\*([^*]+)\*\*/g, '$1');
}

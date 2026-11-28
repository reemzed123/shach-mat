import { describe, expect, it } from 'vitest';
import { sanToHebrew, sanToSpeech, squareHe } from '../src/core/chess/hebrew';
import { richTextToSpeech } from '../src/core/chess/richTextSpeech';

describe('Hebrew notation', () => {
  it('maps files a–h to א–ח', () => {
    expect(['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7', 'h8'].map(squareHe)).toEqual(['א1', 'ב2', 'ג3', 'ד4', 'ה5', 'ו6', 'ז7', 'ח8']);
  });
  it('converts SAN to icon + Hebrew tokens', () => {
    expect(sanToHebrew('Nxe5+')).toEqual([{ kind: 'piece', piece: 'n' }, { kind: 'text', text: '×ה5+' }]);
    expect(sanToHebrew('exd5')).toEqual([{ kind: 'text', text: 'ה×ד5' }]);
    expect(sanToHebrew('e8=Q#')).toEqual([{ kind: 'text', text: 'ה8=' }, { kind: 'piece', piece: 'q' }, { kind: 'text', text: '#' }]);
    expect(sanToHebrew('Nbd7')).toEqual([{ kind: 'piece', piece: 'n' }, { kind: 'text', text: 'בד7' }]);
    expect(sanToHebrew('O-O-O+')).toEqual([{ kind: 'text', text: '0-0-0+' }]);
    // the bishop letter B must not be confused with file b
    expect(sanToHebrew('Bb5')).toEqual([{ kind: 'piece', piece: 'b' }, { kind: 'text', text: 'ב5' }]);
  });
  it('produces speakable Hebrew', () => {
    expect(sanToSpeech('Nf3')).toBe('פרש ל־ו3');
    expect(sanToSpeech('exd5')).toBe('רגלי אוכל ב־ד5');
    expect(sanToSpeech('Qxf7#')).toBe('מלכה אוכלת ב־ו7, שחמט');
    expect(sanToSpeech('O-O')).toBe('הצרחה קצרה');
    expect(sanToSpeech('a8=N+')).toBe('רגלי ל־א8, הופך לפרש, שח');
  });
  it('converts content markup for speech', () => {
    expect(richTextToSpeech('הזז את הרגלי ל-{a8}. נסה {w:Qf7}.')).toBe('הזז את הרגלי ל-א8. נסה מלכה ל־ו7.');
  });
});

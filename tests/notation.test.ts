import { describe, it, expect } from 'vitest';
import { noteToMidi, parseHand } from '../src/songs/notation';

describe('noteToMidi', () => {
  it('çevirir', () => {
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('D#5')).toBe(75);
    expect(noteToMidi('Bb3')).toBe(58);
  });
  it('geçersiz adı reddeder', () => {
    expect(() => noteToMidi('H4')).toThrow();
    expect(() => noteToMidi('C')).toThrow();
  });
});

describe('parseHand', () => {
  it('olayları ve dinlenmeyi çözer', () => {
    expect(parseHand('E4/1 r/0.5 D#5/0.5 C4/2')).toEqual([
      { beat: 0, beats: 1, midi: 64 },
      { beat: 1.5, beats: 0.5, midi: 75 },
      { beat: 2, beats: 2, midi: 60 },
    ]);
  });
  it('boş metin boş liste', () => {
    expect(parseHand('  ')).toEqual([]);
  });
  it('geçersiz belirteçte sıra numarası verir', () => {
    expect(() => parseHand('C4/1 X/1')).toThrow(/2/);
    expect(() => parseHand('C4/0')).toThrow();
  });
});

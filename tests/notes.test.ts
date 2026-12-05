import { describe, it, expect } from 'vitest';
import { midiToFreq, freqToMidi, noteNameTr, isBlackKey } from '../src/core/notes';

describe('notes', () => {
  it('midiToFreq', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5);
    expect(midiToFreq(60)).toBeCloseTo(261.626, 2);
  });
  it('freqToMidi', () => {
    expect(freqToMidi(440)).toBeCloseTo(69, 5);
    expect(freqToMidi(130.81)).toBeCloseTo(48, 1);
  });
  it('noteNameTr', () => {
    expect(noteNameTr(60)).toBe('Do');
    expect(noteNameTr(61)).toBe('Do#');
    expect(noteNameTr(71)).toBe('Si');
  });
  it('isBlackKey', () => {
    expect(isBlackKey(61)).toBe(true);
    expect(isBlackKey(64)).toBe(false);
  });
});

import { test, expect } from 'vitest';
import { synthTone } from './helpers/synth';
import { dominantPitch } from '../src/detect/dominant';

test('C4 → 60 with high clarity', () => {
  const p = dominantPitch(synthTone([60]), 48000)!;
  expect(p.midi).toBe(60);
  expect(p.clarity).toBeGreaterThan(0.9);
});

test('quiet signal → null', () => {
  const s = synthTone([60]).map((x) => x * 0.001);
  expect(dominantPitch(s, 48000)).toBeNull();
});

test('white noise has low clarity or null', () => {
  const p = dominantPitch(synthTone([], { noiseDb: 0 }), 48000);
  expect(p === null || p.clarity < 0.9).toBe(true);
});

test('a quiet high note (C7 at rms ≈ 0.007, as through a phone mic) is still heard', () => {
  const s = synthTone([96]).map((x) => x * 0.02);
  const p = dominantPitch(s, 48000)!;
  expect(p).not.toBeNull();
  expect(p.midi).toBe(96);
});

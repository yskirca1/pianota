import { test, expect } from 'vitest';
import { synthTone } from './helpers/synth';
import { computeSpectrum } from '../src/detect/spectrum';

test('computeSpectrum throws on non-power-of-2 length', () => {
  expect(() => computeSpectrum(new Float32Array(1000), 48000)).toThrow();
});
test('noise-only floorDb is finite and below a pure tone peak', () => {
  const noise = computeSpectrum(synthTone([], { noiseDb: -20 }), 48000);
  expect(Number.isFinite(noise.floorDb)).toBe(true);
  const tone = computeSpectrum(synthTone([69]), 48000);
  const peak = Math.max(...tone.db);
  expect(noise.floorDb).toBeLessThan(peak);
});

import { test, expect } from 'vitest';
import { synthTone } from './helpers/synth';
import { computeSpectrum } from '../src/detect/spectrum';
import { checkExpected } from '../src/detect/expected';

const spec = (m: number[], o = {}) => computeSpectrum(synthTone(m, o), 48000);

test('single C4 present', () => {
  expect(checkExpected(spec([60]), [60]).allPresent).toBe(true);
});
test('neighbour key is not the expected key', () => {
  expect(checkExpected(spec([62]), [60]).allPresent).toBe(false);
});
test('dyad C3+E4 both present', () => {
  expect(checkExpected(spec([48, 64]), [48, 64]).allPresent).toBe(true);
});
test('only one of two dyad notes played', () => {
  const r = checkExpected(spec([48]), [48, 64]);
  expect(r.allPresent).toBe(false);
  expect(r.notes.find(n => n.midi === 48)!.present).toBe(true);
});
test('C3 harmonics do not fake G4', () => {
  const strong = { harmonics: [1, 0.8, 0.7, 0.6, 0.5, 0.4] };
  expect(checkExpected(spec([48], strong), [48, 67]).allPresent).toBe(false);
});
test('octave off is accepted as octaveMatch', () => {
  const n = checkExpected(spec([72]), [60]).notes[0];
  expect(n.present).toBe(false);
  expect(n.octaveMatch).toBe(true);
});
test('works with -20 dB noise', () => {
  expect(checkExpected(spec([60], { noiseDb: -20 }), [60]).allPresent).toBe(true);
});
test('silence/noise only is not present', () => {
  expect(checkExpected(spec([], { noiseDb: -20 }), [60]).allPresent).toBe(false);
});
test('low bass C2 detected', () => {
  expect(checkExpected(spec([36]), [36]).allPresent).toBe(true);
});

// --- Regression tests (fix round 1) ---
const allNotesPresent = (r: ReturnType<typeof checkExpected>) => r.notes.every((n) => n.present);

test('C3 played does not fake expected G4', () => {
  expect(checkExpected(spec([48]), [67]).allPresent).toBe(false);
  expect(checkExpected(spec([48], { noiseDb: -20 }), [67]).allPresent).toBe(false);
});
test('A2 played does not fake expected E4', () => {
  expect(checkExpected(spec([45]), [64]).allPresent).toBe(false);
});
test('C3+G4 both present', () => {
  expect(allNotesPresent(checkExpected(spec([48, 67]), [48, 67]))).toBe(true);
});
test('C3+C4 both present', () => {
  expect(allNotesPresent(checkExpected(spec([48, 60]), [48, 60]))).toBe(true);
});
test('C#2 played, C2 expected → not present', () => {
  expect(checkExpected(spec([37]), [36]).allPresent).toBe(false);
});
test('C major triad per-note present', () => {
  expect(allNotesPresent(checkExpected(spec([60, 64, 67]), [60, 64, 67]))).toBe(true);
  expect(allNotesPresent(checkExpected(spec([60, 64, 67], { noiseDb: -30 }), [60, 64, 67]))).toBe(true);
});
test('C2+B3 both present', () => {
  expect(allNotesPresent(checkExpected(spec([36, 59]), [36, 59]))).toBe(true);
});

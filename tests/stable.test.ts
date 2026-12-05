import { test, expect } from 'vitest';
import { StableNote, SilenceWait } from '../src/calibrate/stable';

const p = (midi: number, clarity = 0.95) => ({ midi, cents: 0, clarity });

test('StableNote fires after 6 clear frames of the same midi', () => {
  const s = new StableNote();
  for (let i = 0; i < 5; i++) expect(s.push(p(36))).toBeNull();
  expect(s.push(p(36))).toBe(36);
});

test('StableNote restarts on a different midi, low clarity or silence', () => {
  const s = new StableNote();
  for (let i = 0; i < 5; i++) s.push(p(36));
  expect(s.push(p(37))).toBeNull();
  for (let i = 0; i < 4; i++) s.push(p(37));
  expect(s.push(p(37, 0.5))).toBeNull();
  for (let i = 0; i < 5; i++) s.push(p(37));
  expect(s.push(null)).toBeNull();
  for (let i = 0; i < 5; i++) expect(s.push(p(37))).toBeNull();
  expect(s.push(p(37))).toBe(37);
});

test('SilenceWait needs 3 consecutive null frames', () => {
  const w = new SilenceWait();
  expect(w.push(null)).toBe(false);
  expect(w.push(null)).toBe(false);
  expect(w.push(p(36, 0.3))).toBe(false);
  expect(w.push(null)).toBe(false);
  expect(w.push(null)).toBe(false);
  expect(w.push(null)).toBe(true);
});

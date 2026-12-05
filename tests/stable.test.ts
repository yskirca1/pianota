import { test, expect } from 'vitest';
import { StableNote, ReleaseWait } from '../src/calibrate/stable';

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

test('ReleaseWait: 3 frames without the held pitch (null, unclear or another midi)', () => {
  const w = new ReleaseWait();
  w.reset(36);
  expect(w.push(null)).toBe(false);
  expect(w.push(p(36, 0.5))).toBe(false); // unclear counts as released
  expect(w.push(p(36))).toBe(false); // held pitch back clearly → restart
  expect(w.push(p(48))).toBe(false); // other midi (e.g. noise/room) counts as released
  expect(w.push(null)).toBe(false);
  expect(w.push(p(37, 0.95))).toBe(true);
});

test('ReleaseWait keeps waiting while the held pitch sounds clearly', () => {
  const w = new ReleaseWait(3, 0.9);
  w.reset(60);
  for (let i = 0; i < 20; i++) expect(w.push(p(60))).toBe(false);
});

test('ReleaseWait releases under steady noise that never reads as null', () => {
  const w = new ReleaseWait();
  w.reset(60);
  expect(w.push(p(43, 0.4))).toBe(false);
  expect(w.push(p(51, 0.6))).toBe(false);
  expect(w.push(p(47, 0.3))).toBe(true);
});

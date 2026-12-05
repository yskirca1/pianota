import { describe, it, expect } from 'vitest';
import { keyboardLayout } from '../src/ui/keyboardLayout';

describe('keyboardLayout', () => {
  it('lays out 61 keys', () => {
    const keys = keyboardLayout(36, 96);
    expect(keys).toHaveLength(61);
    expect(keys.filter((k) => !k.black)).toHaveLength(36);
    expect(keys.find((k) => k.midi === 37)!.black).toBe(true);
  });
  it('white keys are 1 unit wide at consecutive positions', () => {
    const w = keyboardLayout(36, 48).filter((k) => !k.black);
    w.forEach((k, i) => { expect(k.x).toBe(i); expect(k.w).toBe(1); });
  });
  it('black keys are narrower and sit between whites', () => {
    const keys = keyboardLayout(36, 48);
    const cs = keys.find((k) => k.midi === 37)!;
    expect(cs.w).toBeLessThan(1);
    expect(cs.x + cs.w / 2).toBeCloseTo(1, 5);
  });
});

import { stripStart } from '../src/ui/keyboardLayout';

describe('stripStart', () => {
  const keys = keyboardLayout(36, 96);
  it('returns 0 with no marks', () => expect(stripStart(keys, [], 14)).toBe(0));
  it('centers on the span of both hands', () => {
    const s = stripStart(keys, [48, 72], 14); // whites 7 .. 14 -> span fits
    const xs = [48, 72].map((m) => keys.find((k) => k.midi === m)!.x);
    expect(s).toBeLessThanOrEqual(xs[0]);
    expect(s + 14).toBeGreaterThanOrEqual(xs[1] + 1);
  });
  it('keeps lowest mark visible when span too wide', () => {
    const s = stripStart(keys, [40, 96], 14);
    const x = keys.find((k) => k.midi === 40)!.x;
    expect(s).toBeLessThanOrEqual(x);
    expect(s + 14).toBeGreaterThan(x);
  });
  it('clamps to the keyboard edges', () => {
    expect(stripStart(keys, [36], 14)).toBe(0);
    expect(stripStart(keys, [96], 14)).toBe(36 - 14);
  });
});

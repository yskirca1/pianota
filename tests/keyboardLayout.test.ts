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

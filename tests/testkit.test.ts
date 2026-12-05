import { describe, it, expect } from 'vitest';
import { buildTestSequence } from '../src/testkit/sequence';
import { summarize, summaryText, type ItemResult } from '../src/testkit/metrics';

const r = { low: 36, high: 96, keyCount: 61, shift: 0 } as const;

describe('buildTestSequence', () => {
  it('builds 20 singles + 10 duals within range, deterministic, with repeats', () => {
    const seq = buildTestSequence(r, 1);
    expect(seq.filter((i) => i.kind === 'single')).toHaveLength(20);
    expect(seq.filter((i) => i.kind === 'dual')).toHaveLength(10);
    expect(seq.flatMap((i) => i.notes).every((n) => n >= 36 && n <= 96)).toBe(true);
    expect(buildTestSequence(r, 1)).toEqual(seq);
    expect(
      seq.some(
        (it, i) =>
          i > 0 && it.kind === 'single' && seq[i - 1].kind === 'single' && seq[i - 1].notes[0] === it.notes[0],
      ),
    ).toBe(true);
  });

  it('stays within a narrow range and keeps repeats for many seeds', () => {
    const narrow = { low: 36, high: 84, keyCount: 49, shift: 0 } as const;
    for (let seed = 0; seed < 50; seed++) {
      const seq = buildTestSequence(narrow, seed);
      expect(seq.flatMap((i) => i.notes).every((n) => n >= 36 && n <= 84)).toBe(true);
      const singles = seq.filter((i) => i.kind === 'single');
      const reps = singles.filter((it, i) => i > 0 && singles[i - 1].notes[0] === it.notes[0]).length;
      expect(reps).toBeGreaterThanOrEqual(2);
      for (const d of seq.filter((i) => i.kind === 'dual')) {
        expect(d.notes[0]).toBeGreaterThanOrEqual(48);
        expect(d.notes[0]).toBeLessThanOrEqual(59);
        expect(d.notes[1]).toBeGreaterThanOrEqual(60);
        expect(d.notes[1]).toBeLessThanOrEqual(72);
      }
    }
  });

  it('never builds dyads at or near an octave / two octaves (right − left ∉ {11,12,13,23,24})', () => {
    const ranges = [
      { low: 36, high: 84, keyCount: 49, shift: 0 },
      { low: 36, high: 96, keyCount: 61, shift: 0 },
      { low: 28, high: 103, keyCount: 76, shift: 0 },
      { low: 21, high: 108, keyCount: 88, shift: 0 },
    ] as const;
    for (const range of ranges) {
      for (let seed = 0; seed < 200; seed++) {
        const seq = buildTestSequence(range, seed);
        expect(buildTestSequence(range, seed)).toEqual(seq);
        for (const d of seq.filter((i) => i.kind === 'dual')) {
          expect([11, 12, 13, 23, 24]).not.toContain(d.notes[1] - d.notes[0]);
          expect(d.notes.every((n) => n >= range.low && n <= range.high)).toBe(true);
        }
      }
    }
  });
});

const ok = (kind: 'single' | 'dual', n: number, det: number, fw = 0): ItemResult[] =>
  Array.from({ length: n }, (_, i) => ({
    kind,
    detected: i < det,
    falseWrongs: i < fw ? 1 : 0,
    octaveOff: false,
    ms: 800,
  }));

describe('summarize', () => {
  it('computes pass/fail', () => {
    let s = summarize([...ok('single', 20, 19), ...ok('dual', 10, 9)]);
    expect(s.single.detectRate).toBe(0.95);
    expect(s.passSingle).toBe(true);
    expect(s.passDual).toBe(true);
    s = summarize([...ok('single', 20, 20, 1), ...ok('dual', 10, 8)]);
    expect(s.single.falseWrongRate).toBe(0.05);
    expect(s.passSingle).toBe(false);
    expect(s.passDual).toBe(false);
    expect(summaryText(s, r, 'UA')).toContain('Tek el');
  });

  it('handles empty groups', () => {
    const s = summarize([]);
    expect(s.single).toEqual({ attempts: 0, detectRate: 0, falseWrongRate: 0 });
    expect(s.passSingle).toBe(false);
    expect(s.passDual).toBe(false);
  });
});

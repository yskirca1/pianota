import type { KeyboardRange } from '../calibrate/range';

export type TestItem = { kind: 'single' | 'dual'; notes: number[] };

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [lo, hi] intersected with the keyboard range (falls back to nearest in-range note). */
function pick(rnd: () => number, lo: number, hi: number, range: KeyboardRange): number {
  const a = Math.max(lo, range.low);
  const b = Math.min(hi, range.high);
  if (a > b) return Math.min(range.high, Math.max(range.low, lo));
  return a + Math.floor(rnd() * (b - a + 1));
}

/**
 * Right − left intervals never used for dyads: at/near one or two octaves the
 * left note's harmonics (or its octave match) can complete the dyad on their own.
 */
const EXCLUDED_DYAD_INTERVALS = new Set([11, 12, 13, 23, 24]);
const DYAD_RETRIES = 20;

/** Right-hand note in 60-72 whose interval to `left` is not excluded (deterministic). */
function pickRight(rnd: () => number, left: number, range: KeyboardRange): number {
  for (let i = 0; i < DYAD_RETRIES; i++) {
    const r = pick(rnd, 60, 72, range);
    if (!EXCLUDED_DYAD_INTERVALS.has(r - left)) return r;
  }
  for (let r = Math.max(60, range.low); r <= Math.min(72, range.high); r++) {
    if (!EXCLUDED_DYAD_INTERVALS.has(r - left)) return r;
  }
  return pick(rnd, 60, 72, range);
}

/** 20 singles (60-84) then 10 duals (left 48-59 + right 60-72, no near-octave intervals), all within range; deterministic per seed. */
export function buildTestSequence(range: KeyboardRange, seed: number): TestItem[] {
  const rnd = mulberry32(seed);
  const singles: number[] = [];
  for (let i = 0; i < 20; i++) singles.push(pick(rnd, 60, 84, range));
  // Guarantee repeated consecutive notes (to test re-attacks of the same key).
  singles[5] = singles[4];
  singles[13] = singles[12];
  const items: TestItem[] = singles.map((n) => ({ kind: 'single', notes: [n] }));
  for (let i = 0; i < 10; i++) {
    const left = pick(rnd, 48, 59, range);
    items.push({ kind: 'dual', notes: [left, pickRight(rnd, left, range)] });
  }
  return items;
}

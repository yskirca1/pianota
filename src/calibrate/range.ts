export type KeyboardRange = { low: number; high: number; keyCount: 49 | 61 | 76 | 88; shift: number };

const STANDARD: { keyCount: 49 | 61 | 76 | 88; low: number; high: number }[] = [
  { keyCount: 49, low: 36, high: 84 },
  { keyCount: 61, low: 36, high: 96 },
  { keyCount: 76, low: 28, high: 103 },
  { keyCount: 88, low: 21, high: 108 },
];

/** Infer keyboard size and octave shift from the heard lowest/highest keys. */
export function rangeFromCalibration(
  heardLow: number,
  heardHigh: number,
): KeyboardRange | { error: 'unknown-span' | 'reversed' } {
  if (heardHigh <= heardLow) return { error: 'reversed' };
  const span = heardHigh - heardLow;
  const std = STANDARD.find((s) => Math.abs(span - (s.high - s.low)) <= 1);
  if (!std) return { error: 'unknown-span' };
  const shift = Math.round((heardLow - std.low) / 12) * 12;
  return { low: std.low, high: std.high, keyCount: std.keyCount, shift };
}

/** Standard range for a manually chosen keyboard size (no octave shift). */
export function manualRange(keyCount: 49 | 61 | 76 | 88): KeyboardRange {
  const std = STANDARD.find((s) => s.keyCount === keyCount)!;
  return { low: std.low, high: std.high, keyCount, shift: 0 };
}

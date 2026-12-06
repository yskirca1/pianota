import type { KeyboardRange } from '../calibrate/range';

/** Keyboard range plus how it was obtained (shown in the result text). */
export type Calibration = {
  range: KeyboardRange;
  heardLow: number | null;
  heardHigh: number | null;
  manual: boolean;
};

const KEY = 'pianota.calibration.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function saveCalibration(storage: Store, c: Calibration): void {
  try {
    storage.setItem(KEY, JSON.stringify(c));
  } catch {
    // Storage full or blocked: calibration just won't persist.
  }
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNumOrNull = (v: unknown): v is number | null => v === null || (typeof v === 'number' && Number.isFinite(v));

export function loadCalibration(storage: Store): Calibration | null {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return null;
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (typeof o !== 'object' || o === null) return null;
    const r = o.range as Record<string, unknown> | null;
    if (typeof r !== 'object' || r === null) return null;
    if (!isInt(r.low) || !isInt(r.high) || !isInt(r.shift) || !isInt(r.keyCount)) return null;
    if (r.low > r.high || r.shift % 12 !== 0) return null;
    if (![49, 61, 76, 88].includes(r.keyCount)) return null;
    if (!isNumOrNull(o.heardLow) || !isNumOrNull(o.heardHigh) || typeof o.manual !== 'boolean') return null;
    return {
      range: { low: r.low, high: r.high, keyCount: r.keyCount as KeyboardRange['keyCount'], shift: r.shift },
      heardLow: o.heardLow,
      heardHigh: o.heardHigh,
      manual: o.manual,
    };
  } catch {
    return null;
  }
}

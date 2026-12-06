import { describe, expect, test } from 'vitest';
import { loadCalibration, saveCalibration } from '../src/app/calibrationStore';
import { memoryStorage } from './helpers/memoryStorage';

const good = { range: { low: 36, high: 96, keyCount: 61 as const, shift: 0 }, heardLow: 36, heardHigh: 96, manual: false };

describe('calibrationStore', () => {
  test('round-trips', () => {
    const s = memoryStorage();
    saveCalibration(s, good);
    expect(loadCalibration(s)).toEqual(good);
  });
  test('missing -> null', () => {
    expect(loadCalibration(memoryStorage())).toBeNull();
  });
  test('accepts manual with null heard values and shift 12', () => {
    const s = memoryStorage();
    const c = { range: { low: 36, high: 84, keyCount: 49 as const, shift: 12 }, heardLow: null, heardHigh: null, manual: true };
    saveCalibration(s, c);
    expect(loadCalibration(s)).toEqual(c);
  });
  test('rejects malformed data', () => {
    const mk = (over: object) => JSON.stringify({ ...good, ...over });
    const r = (o: object) => ({ ...good.range, ...o });
    const bad = [
      '{', 'null', '[]', '{}',
      mk({ range: r({ low: 96, high: 36 }) }),
      mk({ range: r({ keyCount: 60 }) }),
      mk({ range: r({ shift: 5 }) }),
      mk({ range: r({ low: 36.5 }) }),
      mk({ range: r({ high: null }) }),
      mk({ range: r({ shift: '0' }) }),
      mk({ heardLow: 'x' }),
      mk({ heardHigh: undefined }),
      mk({ manual: 'no' }),
      mk({ range: null }),
    ];
    for (const b of bad) {
      const st = memoryStorage();
      st.setItem('pianota.calibration.v1', b);
      expect(loadCalibration(st), b).toBeNull();
    }
  });
  test('storage errors are swallowed', () => {
    const boom = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('y'); } };
    expect(loadCalibration(boom)).toBeNull();
    expect(() => saveCalibration(boom, good)).not.toThrow();
  });
});

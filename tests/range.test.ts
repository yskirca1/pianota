import { describe, it, expect } from 'vitest';
import { rangeFromCalibration } from '../src/calibrate/range';

describe('rangeFromCalibration', () => {
  it('matches standard sizes', () => {
    expect(rangeFromCalibration(36, 96)).toEqual({ low: 36, high: 96, keyCount: 61, shift: 0 });
    expect(rangeFromCalibration(48, 108)).toEqual({ low: 36, high: 96, keyCount: 61, shift: 12 });
    expect(rangeFromCalibration(36, 84)).toMatchObject({ keyCount: 49 });
    expect(rangeFromCalibration(28, 103)).toMatchObject({ keyCount: 76 });
    expect(rangeFromCalibration(21, 108)).toMatchObject({ keyCount: 88, shift: 0 });
  });
  it('tolerates span off by one', () => {
    expect(rangeFromCalibration(36, 97)).toMatchObject({ keyCount: 61, low: 36, high: 96, shift: 0 });
  });
  it('supports negative shift', () => {
    expect(rangeFromCalibration(24, 84)).toEqual({ low: 36, high: 96, keyCount: 61, shift: -12 });
  });
  it('errors', () => {
    expect(rangeFromCalibration(36, 90)).toEqual({ error: 'unknown-span' });
    expect(rangeFromCalibration(96, 36)).toEqual({ error: 'reversed' });
  });
});

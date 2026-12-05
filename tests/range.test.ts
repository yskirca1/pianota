import { describe, it, expect } from 'vitest';
import { rangeFromCalibration, manualRange } from '../src/calibrate/range';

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

describe('manualRange', () => {
  it('returns the standard range with shift 0', () => {
    expect(manualRange(49)).toEqual({ low: 36, high: 84, keyCount: 49, shift: 0 });
    expect(manualRange(61)).toEqual({ low: 36, high: 96, keyCount: 61, shift: 0 });
    expect(manualRange(76)).toEqual({ low: 28, high: 103, keyCount: 76, shift: 0 });
    expect(manualRange(88)).toEqual({ low: 21, high: 108, keyCount: 88, shift: 0 });
  });
});

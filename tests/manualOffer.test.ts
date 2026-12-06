import { expect, test } from 'vitest';
import { offerManual, MANUAL_AFTER_FAILURES, MANUAL_AFTER_MS } from '../src/calibrate/manualOffer';

test('manual keyboard-size choice: after two failed attempts, or 20 s on one attempt', () => {
  expect(MANUAL_AFTER_FAILURES).toBe(2);
  expect(MANUAL_AFTER_MS).toBe(20000);
  expect(offerManual(0, 0)).toBe(false);
  expect(offerManual(1, 19999)).toBe(false);
  expect(offerManual(0, 20000)).toBe(true);
  expect(offerManual(2, 0)).toBe(true);
});

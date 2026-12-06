/** Failed calibrations before the manual keyboard-size choice is offered. */
export const MANUAL_AFTER_FAILURES = 2;
/** ...or this long on one attempt without a result. */
export const MANUAL_AFTER_MS = 20000;

/** Whether calibration should offer choosing the keyboard size by hand. */
export function offerManual(failures: number, attemptMs: number): boolean {
  return failures >= MANUAL_AFTER_FAILURES || attemptMs >= MANUAL_AFTER_MS;
}

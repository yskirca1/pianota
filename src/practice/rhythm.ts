/** A press this close before the timing window opens is still accepted when it opens. */
export const EARLY_GRACE_MS = 100;

/**
 * Rhythm mode: what to do with a recognised press at `pressMs`. 'accept' = inside the
 * window or at most EARLY_GRACE_MS before it opens (kept until it opens); 'retry' =
 * too early or too late, the note must be struck again.
 */
export function rhythmPressAction(pressMs: number, windowOpenMs: number, windowCloseMs: number): 'accept' | 'retry' {
  return pressMs >= windowOpenMs - EARLY_GRACE_MS && pressMs <= windowCloseMs ? 'accept' : 'retry';
}

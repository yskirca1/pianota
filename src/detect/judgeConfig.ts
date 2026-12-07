import type { KeyboardRange } from '../calibrate/range';
import { NoteJudge } from './judge';

/** Analysis cadence: 40 frames/s halves press → green latency vs 50 ms. */
export const HOP_MS = 25;

/**
 * The judge settings shared by the mic test and the practice screen.
 * Frame counts keep the original durations at the 25 ms cadence:
 * 3 frames = 75 ms stable to accept, 4 = 100 ms release, 12 = 300 ms stable to say "wrong".
 */
export function createJudge(range: KeyboardRange): NoteJudge {
  return new NoteJudge({
    heardRange: { low: range.low + range.shift, high: range.high + range.shift },
    presentFrames: 3,
    absentFrames: 4,
    wrongFrames: 12,
    // A press must be real: the overall level jumps ≥ 4 dB over its recent maximum
    // and the note rises ≥ 12 dB over its own quiet level. Room noise, hum and the
    // previous note fading out never do both.
    onsetRiseDb: 12,
    levelRiseDb: 4,
    // Single notes: the pitch detector decides (a wrong key reads as that key).
    pitchDecides: true,
    // A real note under the previous one's ringing tail often reads 0.8–0.9 clear, or
    // as a low "missing fundamental" of the two; then the spectrum decides.
    matchClarity: 0.8,
    spectralFallback: true,
  });
}

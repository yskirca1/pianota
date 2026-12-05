import { describe, expect, test } from 'vitest';
import { analyzeFrame } from '../src/audio/analyzer';
import { NoteJudge } from '../src/detect/judge';
import { midiToFreq } from '../src/core/notes';

// End-to-end: a key press in pink-ish room noise, streamed frame by frame (25 ms hop,
// 8192-sample window) through analysis and the judge with the test screen's settings.
const SR = 48000;

function press(notes: number[], seed = 7): Float32Array {
  let x = seed;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32 - 0.5);
  const out = new Float32Array(Math.round(2.6 * SR));
  let b = 0;
  for (let i = 0; i < out.length; i++) {
    b = 0.98 * b + rnd() * 0.4;
    out[i] = 0.002 * b;
    if (i < SR) continue;
    const t = (i - SR) / SR;
    const env = Math.exp(-t / 1.5) * Math.min(1, t / 0.005);
    for (const m of notes) {
      let s = 0;
      [1, 0.5, 0.33, 0.25].forEach((a, k) => (s += a * Math.sin(2 * Math.PI * midiToFreq(m) * (k + 1) * t)));
      out[i] += (0.05 * env * s) / notes.length;
    }
  }
  return out;
}

function accepted(sig: Float32Array, target: number[]): boolean {
  const j = new NoteJudge({ presentFrames: 3, absentFrames: 4, wrongFrames: 12, onsetRiseDb: 12, levelRiseDb: 4, pitchDecides: true });
  j.setTarget(target, []);
  for (let t = 200; t <= 2600; t += 25) {
    const end = Math.round((t / 1000) * SR);
    if (end < 8192) continue;
    if (j.push(analyzeFrame(sig.subarray(end - 8192, end), SR, t, target)).verdict === 'correct') return true;
  }
  return false;
}

describe('pressing a wrong key never completes the target', () => {
  // Cases that were accepted before the prominence rule (room noise at the target
  // frequency counted as the note once any key was pressed).
  // [target, pressed, noise seed]: each of these was accepted before the rule.
  for (const [target, wrong, seed] of [
    [40, 35, 515], [44, 37, 565], [48, 41, 617], [48, 51, 627], [56, 49, 721],
    [64, 57, 825], [76, 69, 981], [80, 83, 1043], [80, 88, 1048], [88, 81, 1137],
  ] as const) {
    test(`target ${target}, pressed ${wrong}`, () => expect(accepted(press([wrong], seed), [target])).toBe(false));
  }
});

describe('pressing the right key still completes it', () => {
  for (const notes of [[36], [48], [60], [72], [84], [96], [50, 66]]) {
    test(`pressed ${notes.join('+')}`, () => expect(accepted(press(notes), notes)).toBe(true));
  }
});

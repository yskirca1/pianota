import { describe, expect, test } from 'vitest';
import { synthTone } from './helpers/synth';
import { analyzeFrame } from '../src/audio/analyzer';
import { NoteJudge } from '../src/detect/judge';
import { computeSpectrum } from '../src/detect/spectrum';
import { checkExpected } from '../src/detect/expected';

/** Feeds `frames` identical frames of `sounding` into a judge targeting `target` after `previous`. */
function judgeWhileSounding(sounding: number[], target: number[], previous: number[], frames = 40) {
  const samples = synthTone(sounding);
  const j = new NoteJudge();
  j.setTarget(target, previous);
  // Only the target notes are sent to detection (C1). The input is stationary,
  // so one analysis is reused for every frame.
  const f = analyzeFrame(samples, 48000, 0, target);
  const verdicts: string[] = [];
  for (let i = 0; i < frames; i++) verdicts.push(j.push({ ...f, timeMs: i * 50 }).verdict);
  return verdicts;
}

describe('C1: a still-sounding previous note never completes the next target', () => {
  test('adjacent (±1) target is not correct while only the previous note sounds', () => {
    for (let prev = 60; prev <= 84; prev++) {
      for (const d of [-1, 1]) {
        expect(judgeWhileSounding([prev], [prev + d], [prev]), `${prev}->${prev + d}`).not.toContain('correct');
      }
    }
  });

  test('octave (±12) target is not correct while only the previous note sounds', () => {
    for (let prev = 60; prev <= 84; prev++) {
      for (const d of [-12, 12]) {
        expect(judgeWhileSounding([prev], [prev + d], [prev]), `${prev}->${prev + d}`).not.toContain('correct');
      }
    }
  });

  test('previous 60 sounding, target 61: not present at detection level', () => {
    const f = analyzeFrame(synthTone([60]), 48000, 0, [61]);
    expect(f.presence[0].present).toBe(false);
    expect(f.presence[0].octaveMatch).toBe(false);
  });

  test('any single (prev,target) pair in 60..84: previous alone never completes the target', () => {
    for (let prev = 60; prev <= 84; prev++) {
      for (let t = 60; t <= 84; t++) {
        if (t === prev) continue;
        expect(judgeWhileSounding([prev], [t], [prev], 12), `${prev}->${t}`).not.toContain('correct');
      }
    }
  });

  test('the target is still detected after the previous note is released', () => {
    const j = new NoteJudge();
    j.setTarget([72], [60]);
    const prev = synthTone([60]);
    const target = synthTone([72]);
    let t = 0;
    const push = (s: Float32Array) => j.push(analyzeFrame(s, 48000, (t += 50), [72])).verdict;
    for (let i = 0; i < 5; i++) expect(push(prev)).toBe('waiting');
    expect(push(new Float32Array(8192))).toBe('waiting');
    expect(push(new Float32Array(8192))).toBe('waiting');
    const after = [push(target), push(target), push(target)];
    expect(after[2]).toBe('correct');
  });
});

describe('I1: left hand alone never completes a near-octave dyad', () => {
  const spec = (m: number[]) => computeSpectrum(synthTone(m), 48000);
  test('left only, expected [L, L+11] and [L, L+12] → not allPresent', () => {
    for (let L = 48; L <= 59; L++) {
      for (const d of [11, 12, 13]) {
        expect(checkExpected(spec([L]), [L, L + d]).allPresent, `${L}+${d}`).toBe(false);
      }
    }
  });
});

import { describe, expect, test } from 'vitest';
import { analyzeFrame } from '../src/audio/analyzer';
import { createJudge } from '../src/detect/judgeConfig';
import { midiToFreq } from '../src/core/notes';

// End-to-end: a short performance (keys held then released, like an org voice that
// sustains while the key is down) in pink-ish room noise, judged step by step the way
// the practice screen does it: on 'correct' the next step becomes the target, with the
// step before as `previous`.
const SR = 48000;
const RANGE = { low: 36, high: 96, keyCount: 61, shift: 0 } as const;

type Press = { midi: number; on: number; off: number }; // ms

function perform(presses: Press[], totalMs: number, seed = 11): Float32Array {
  let x = seed;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32 - 0.5);
  const out = new Float32Array(Math.round((totalMs / 1000) * SR));
  let b = 0;
  for (let i = 0; i < out.length; i++) {
    b = 0.98 * b + rnd() * 0.4;
    out[i] = 0.002 * b;
  }
  for (const p of presses) {
    const f = midiToFreq(p.midi);
    const on = Math.round((p.on / 1000) * SR);
    const off = Math.round((p.off / 1000) * SR);
    for (let i = on; i < Math.min(out.length, off + Math.round(0.03 * SR)); i++) {
      const t = (i - on) / SR;
      const attack = Math.min(1, t / 0.005);
      const release = i > off ? Math.max(0, 1 - (i - off) / (0.03 * SR)) : 1; // 30 ms release
      let s = 0;
      [1, 0.6, 0.4, 0.3].forEach((a, k) => (s += a * Math.sin(2 * Math.PI * f * (k + 1) * t)));
      out[i] += 0.04 * attack * release * s;
    }
  }
  return out;
}

/** Steps accepted, in order, when the targets are played as `presses`. */
function play(targets: number[], presses: Press[], totalMs: number): number {
  const judge = createJudge(RANGE);
  const sig = perform(presses, totalMs);
  let i = 0;
  judge.setTarget([targets[0]], []);
  for (let t = 200; t <= totalMs && i < targets.length; t += 25) {
    const end = Math.round((t / 1000) * SR);
    if (end < 8192) continue;
    const r = judge.push(analyzeFrame(sig.subarray(end - 8192, end), SR, t, [targets[i]]));
    if (r.verdict === 'correct') {
      i++;
      if (i < targets.length) judge.setTarget([targets[i]], [targets[i - 1]]);
    }
  }
  return i;
}

/** Each note held `holdMs`, then a `gapMs` silence before the next. */
function detached(midis: number[], startMs: number, holdMs: number, gapMs: number): Press[] {
  return midis.map((midi, k) => {
    const on = startMs + k * (holdMs + gapMs);
    return { midi, on, off: on + holdMs };
  });
}

describe('a real key press is recognised in a running piece', () => {
  test('the same note three times (released 80 ms between presses)', () => {
    const presses = detached([64, 64, 64], 1000, 400, 80);
    expect(play([64, 64, 64], presses, 3000)).toBe(3);
  });

  test('the same note three times, quick (released 40 ms between presses)', () => {
    const presses = detached([64, 64, 64], 1000, 300, 40);
    expect(play([64, 64, 64], presses, 3000)).toBe(3);
  });

  test('legato: each key pressed while the previous is still held (60 ms overlap)', () => {
    const midis = [60, 62, 64, 65, 67];
    const presses = midis.map((midi, k) => ({ midi, on: 1000 + k * 400, off: 1000 + (k + 1) * 400 + 60 }));
    expect(play(midis, presses, 3600)).toBe(5);
  });

  test('a melody at two notes per second, keys released 30 ms early', () => {
    const midis = [64, 64, 65, 67, 67, 65, 64, 62];
    const presses = detached(midis, 1000, 470, 30);
    expect(play(midis, presses, 5400)).toBe(8);
  });
});

describe('a held key is not a second press', () => {
  // The same note asked twice, the key pressed once and held: only the first counts.
  for (const midi of [36, 48, 64, 84]) {
    test(`held ${midi} for 1.5 s`, () => {
      expect(play([midi, midi], [{ midi, on: 1000, off: 2500 }], 3000)).toBe(1);
    });
  }

  test('silence (room noise only) completes nothing', () => {
    expect(play([60], [], 3000)).toBe(0);
  });
});

describe('fast repeated notes', () => {
  // A key tapped quickly: the release-and-press dip can come before the previous
  // step is even accepted (acceptance needs ~75 ms of stable pitch).
  for (const [hold, gap] of [[200, 40], [140, 35], [100, 30]] as const) {
    test(`same note 6 times, held ${hold} ms with ${gap} ms gaps`, () => {
      const presses = detached([64, 64, 64, 64, 64, 64], 1000, hold, gap);
      expect(play([64, 64, 64, 64, 64, 64], presses, 1000 + 6 * (hold + gap) + 800)).toBe(6);
    });
  }

  test('fast mixed melody: repeated notes at ~7 notes per second', () => {
    const midis = [67, 67, 67, 64, 65, 65, 65, 62];
    const presses = detached(midis, 1000, 110, 30);
    expect(play(midis, presses, 3000)).toBe(8);
  });
});

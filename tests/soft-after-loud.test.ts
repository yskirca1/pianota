import { describe, expect, test } from 'vitest';
import { analyzeFrame } from '../src/audio/analyzer';
import { createJudge } from '../src/detect/judgeConfig';
import { midiToFreq } from '../src/core/notes';

// Device report: keys pressed correctly were sometimes not recognised. Cause found in
// synthesis: a softer key pressed while the previous (louder) one still rings. The two
// notes together read as a clear, very low "missing fundamental" pitch (e.g. C4 + D4 →
// C1), or the real note reads only 0.8–0.9 clear, and the overall level barely rises,
// so no press was seen. Now the target's own spectral rise counts as its press, and the
// spectrum decides when the pitch detector has no usable answer.
const SR = 48000;
type Press = { midi: number; on: number; off: number; amp: number };
type Voice = { decay: number; rel: number; harm: number[] };
const PIANO: Voice = { decay: 0.8, rel: 0.25, harm: [1, 0.6, 0.4, 0.3] };
const ORGAN: Voice = { decay: 100, rel: 0.05, harm: [1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.2] };

function perform(presses: Press[], totalMs: number, v: Voice): Float32Array {
  let x = 7;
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
    for (let i = on; i < out.length; i++) {
      const t = (i - on) / SR;
      let env = Math.min(1, t / 0.004) * Math.exp(-t / v.decay);
      if (i > off) env *= Math.exp(-(i - off) / SR / v.rel);
      if (env < 1e-4 && i > off) break;
      let s = 0;
      v.harm.forEach((g, k) => (s += g * Math.sin(2 * Math.PI * f * (k + 1) * t)));
      out[i] += 0.04 * p.amp * env * s;
    }
  }
  return out;
}

/** Steps accepted when `targets` are asked and `presses` are played. */
function play(targets: number[], presses: Press[], v: Voice): number {
  const totalMs = presses[presses.length - 1].off + 1500;
  const judge = createJudge({ low: 36, high: 96, keyCount: 61, shift: 0 } as const);
  const sig = perform(presses, totalMs, v);
  let i = 0;
  judge.setTarget([targets[0]], []);
  for (let t = 200; t <= totalMs && i < targets.length; t += 25) {
    const end = Math.round((t / 1000) * SR);
    if (end < 8192) continue;
    if (judge.push(analyzeFrame(sig.subarray(end - 8192, end), SR, t, [targets[i]])).verdict === 'correct') {
      i++;
      if (i < targets.length) judge.setTarget([targets[i]], [targets[i - 1]]);
    }
  }
  return i;
}

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72];
/** Loud and soft keys alternate, each held 400 ms, `gap` ms apart. */
const alternating = (midis: number[], soft: number, gap: number): Press[] =>
  midis.map((midi, k) => {
    const on = 1000 + k * (400 + gap);
    return { midi, on, off: on + 400, amp: k % 2 ? soft : 1 };
  });

describe('a softer key under the previous one’s ringing tail is recognised', () => {
  for (const oct of [-12, 0, 12])
    for (const [rel, soft, gap] of [[0.25, 0.35, 30], [0.25, 0.25, 100], [0.5, 0.5, 30], [0.5, 0.35, 100]] as const)
      test(`octave ${oct / 12}, release ${rel} s, soft ${soft}, gap ${gap} ms`, () => {
        const m = SCALE.map((n) => n + oct);
        expect(play(m, alternating(m, soft, gap), { ...PIANO, rel })).toBe(8);
      });
});

describe('a wrong key is still not accepted', () => {
  // White keys are played; after the first step a black key is asked whose pitch
  // class is never played. Only the first step may pass.
  for (const oct of [-12, 0, 12])
    for (const black of [61, 63, 66, 68, 70])
      test(`octave ${oct / 12}, asked ${black + oct}`, () => {
        const played = SCALE.map((n) => n + oct);
        const asked = played.map((n, k) => (k === 0 ? n : black + oct));
        expect(play(asked, alternating(played, 0.35, 30), { ...PIANO, rel: 0.5 })).toBe(1);
        expect(play(asked, alternating(played, 1, 30), { ...PIANO, rel: 0.5 })).toBe(1);
        expect(play(asked, alternating(played, 0.5, 60), ORGAN)).toBe(1);
      });
});

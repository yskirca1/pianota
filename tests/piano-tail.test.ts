import { expect, test } from 'vitest';
import { analyzeFrame } from '../src/audio/analyzer';
import { createJudge } from '../src/detect/judgeConfig';
import { midiToFreq } from '../src/core/notes';
const SR = 48000;
// piano-like: decays while held (tau decay), release tail (tau rel) after key up
function perform(presses: { midi: number; on: number; off: number }[], totalMs: number, decay: number, rel: number, seed = 11) {
  let x = seed; const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32 - 0.5);
  const out = new Float32Array(Math.round((totalMs / 1000) * SR)); let b = 0;
  for (let i = 0; i < out.length; i++) { b = 0.98 * b + rnd() * 0.4; out[i] = 0.002 * b; }
  for (const p of presses) { const f = midiToFreq(p.midi); const on = Math.round(p.on / 1000 * SR), off = Math.round(p.off / 1000 * SR);
    for (let i = on; i < out.length; i++) { const t = (i - on) / SR; let env = Math.min(1, t / 0.004) * Math.exp(-t / decay);
      if (i > off) env *= Math.exp(-((i - off) / SR) / rel); if (env < 1e-4 && i > off) break;
      let s = 0; [1, 0.6, 0.4, 0.3].forEach((g, k) => (s += g * Math.sin(2 * Math.PI * f * (k + 1) * t))); out[i] += 0.04 * env * s; } }
  return out;
}
function play(targets: number[], presses: any[], totalMs: number, decay: number, rel: number) {
  const j = createJudge({ low: 36, high: 96, keyCount: 61, shift: 0 } as const); const sig = perform(presses, totalMs, decay, rel);
  let i = 0; j.setTarget([targets[0]], []);
  for (let t = 200; t <= totalMs && i < targets.length; t += 25) { const end = Math.round(t / 1000 * SR); if (end < 8192) continue;
    if (j.push(analyzeFrame(sig.subarray(end - 8192, end), SR, t, [targets[i]])).verdict === 'correct') { i++; if (i < targets.length) j.setTarget([targets[i]], [targets[i - 1]]); } }
  return i;
}
// Piano-like voice: fades while held, rings on after release. A fast re-press over the
// ringing tail rises only a few dB; it must still count (device report: fast repeated
// notes were missed).
for (const [decay, rel] of [[1.0, 0.1], [0.6, 0.35]] as const) {
  for (const [hold, gap] of [[300, 60], [200, 40]] as const) {
    test(`same note 6 times, held ${hold} ms / gap ${gap} ms, decay ${decay} s, release ${rel} s`, () => {
      const presses = Array.from({ length: 6 }, (_, k) => ({ midi: 64, on: 1000 + k * (hold + gap), off: 1000 + k * (hold + gap) + hold }));
      expect(play([64, 64, 64, 64, 64, 64], presses, 1000 + 6 * (hold + gap) + 800, decay, rel)).toBe(6);
    });
  }
}
test("a held piano note (fading, no re-press) is not a second press", () => {
  expect(play([64, 64], [{ midi: 64, on: 1000, off: 2600 }], 3000, 0.8, 0.2)).toBe(1);
});

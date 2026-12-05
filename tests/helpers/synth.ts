import { midiToFreq } from '../../src/core/notes';

export type SynthOptions = {
  sampleRate?: number;
  length?: number;
  harmonics?: number[];
  noiseDb?: number;
  seed?: number;
};

/** Deterministic PRNG (mulberry32), returns values in [0, 1). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Synthesizes a harmonic tone mix for the given MIDI notes (test helper).
 * The tone mix is normalized to peak amplitude 0.5. `noiseDb` adds white
 * Gaussian noise relative to the tone RMS (or to 0.3 RMS when `midis` is empty).
 */
export function synthTone(midis: number[], opts: SynthOptions = {}): Float32Array {
  const sampleRate = opts.sampleRate ?? 48000;
  const length = opts.length ?? 8192;
  const harmonics = opts.harmonics ?? [1, 0.5, 0.33, 0.25];
  const seed = opts.seed ?? 1;

  const tone = new Float64Array(length);
  for (const midi of midis) {
    const f0 = midiToFreq(midi);
    harmonics.forEach((amp, i) => {
      const w = (2 * Math.PI * f0 * (i + 1)) / sampleRate;
      for (let n = 0; n < length; n++) tone[n] += amp * Math.sin(w * n);
    });
  }

  let peak = 0;
  for (let n = 0; n < length; n++) peak = Math.max(peak, Math.abs(tone[n]));
  if (peak > 0) for (let n = 0; n < length; n++) tone[n] *= 0.5 / peak;

  if (opts.noiseDb !== undefined) {
    let refRms = 0.3;
    if (midis.length > 0) {
      let sum = 0;
      for (let n = 0; n < length; n++) sum += tone[n] * tone[n];
      refRms = Math.sqrt(sum / length);
    }
    const noiseRms = refRms * Math.pow(10, opts.noiseDb / 20);
    const rand = mulberry32(seed);
    for (let n = 0; n < length; n++) {
      // Box-Muller: standard normal sample.
      const u1 = Math.max(rand(), 1e-12);
      const u2 = rand();
      const g = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      tone[n] += noiseRms * g;
    }
  }

  return Float32Array.from(tone);
}

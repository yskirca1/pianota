import { PitchDetector } from 'pitchy';
import { freqToMidi } from '../core/notes';

export type DominantPitch = { midi: number; cents: number; clarity: number };

const WINDOW = 4096;
/** Below this the frame is treated as silence. High notes reach a phone mic weakly (C7 ≈ 0.007). */
const MIN_RMS = 0.002;
const MIN_HZ = 27;
const MAX_HZ = 4200;

const detectors = new Map<number, PitchDetector<Float32Array>>();

/** Single clearly sounding pitch in the last 4096 samples, or null. */
export function dominantPitch(frame: Float32Array, sampleRate: number): DominantPitch | null {
  const n = Math.min(WINDOW, frame.length);
  const buf = frame.subarray(frame.length - n);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += buf[i] * buf[i];
  if (n === 0 || Math.sqrt(sum / n) < MIN_RMS) return null;

  let det = detectors.get(n);
  if (!det) {
    det = PitchDetector.forFloat32Array(n);
    detectors.set(n, det);
  }
  const [freq, clarity] = det.findPitch(buf, sampleRate);
  if (!Number.isFinite(freq) || freq < MIN_HZ || freq > MAX_HZ) return null;
  const m = freqToMidi(freq);
  const midi = Math.round(m);
  return { midi, cents: (m - midi) * 100, clarity };
}

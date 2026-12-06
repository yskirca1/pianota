import { computeSpectrum } from '../detect/spectrum';
import { checkExpected } from '../detect/expected';
import { dominantPitch } from '../detect/dominant';
import type { FrameAnalysis } from '../detect/judge';

const RECENT_SAMPLES = 768; // 16 ms at 48 kHz
const DIP_HOP = 256;
const DIP_STEPS = 4; // blocks ending 0..4 hops back: the newest ~37 ms

export function analyzeFrame(
  samples: Float32Array,
  sampleRate: number,
  timeMs: number,
  notes: number[],
): FrameAnalysis {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  // A key released and pressed again shows up as a short dip and a rise, which the long
  // window above smears out. recentRms = the newest 16 ms; dipRms = the quietest 16 ms
  // block sliding over the newest ~37 ms, so a gap that falls between two analysis
  // frames (25 ms apart) is still seen. 16 ms is longer than one cycle of the lowest
  // key (C2, 15 ms), so a held bass never looks like a dip.
  const blockRms = (end: number) => {
    const start = Math.max(0, end - RECENT_SAMPLES);
    let e = 0;
    for (let i = start; i < end; i++) e += samples[i] * samples[i];
    return end > start ? Math.sqrt(e / (end - start)) : 0;
  };
  const recentRms = blockRms(samples.length);
  let dipRms = recentRms;
  for (let k = 1; k <= DIP_STEPS; k++) {
    const end = samples.length - k * DIP_HOP;
    if (end - RECENT_SAMPLES < 0) break;
    dipRms = Math.min(dipRms, blockRms(end));
  }
  const dominant = dominantPitch(samples, sampleRate);
  const presence =
    notes.length === 0
      ? []
      : checkExpected(
          computeSpectrum(samples, sampleRate),
          notes,
          dominant ? [dominant.midi] : [],
        ).notes.filter((p) => notes.includes(p.midi));
  return { timeMs, rms, recentRms, dipRms, presence, dominant };
}

/**
 * Analyses the latest audio every `hopMs`. Frames are chained with setTimeout so a
 * slow phone never runs two analyses at once. `onFrame` also gets the analysis cost.
 */
export function startLoop(
  analyser: AnalyserNode,
  getNotes: () => number[],
  onFrame: (f: FrameAnalysis, computeMs: number) => void,
  hopMs = 50,
): () => void {
  const buf = new Float32Array(analyser.fftSize);
  const sampleRate = analyser.context.sampleRate;
  let warned = false;
  let stopped = false;
  let id: ReturnType<typeof setTimeout> | undefined;
  const tick = () => {
    if (stopped) return;
    const start = performance.now();
    try {
      analyser.getFloatTimeDomainData(buf);
      const f = analyzeFrame(buf, sampleRate, start, getNotes());
      onFrame(f, performance.now() - start);
    } catch (err) {
      if (!warned) {
        warned = true;
        console.warn('Pianota: analiz karesi atlandı', err);
      }
    }
    if (!stopped) id = setTimeout(tick, Math.max(0, hopMs - (performance.now() - start)));
  };
  id = setTimeout(tick, hopMs);
  return () => {
    stopped = true;
    clearTimeout(id);
  };
}

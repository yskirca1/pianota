import { computeSpectrum } from '../detect/spectrum';
import { checkExpected } from '../detect/expected';
import { dominantPitch } from '../detect/dominant';
import type { FrameAnalysis } from '../detect/judge';

export function analyzeFrame(
  samples: Float32Array,
  sampleRate: number,
  timeMs: number,
  notes: number[],
): FrameAnalysis {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  const rms = samples.length ? Math.sqrt(sum / samples.length) : 0;
  const dominant = dominantPitch(samples, sampleRate);
  const presence =
    notes.length === 0
      ? []
      : checkExpected(
          computeSpectrum(samples, sampleRate),
          notes,
          dominant ? [dominant.midi] : [],
        ).notes.filter((p) => notes.includes(p.midi));
  return { timeMs, rms, presence, dominant };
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

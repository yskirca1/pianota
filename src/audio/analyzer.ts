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

export function startLoop(
  analyser: AnalyserNode,
  getNotes: () => number[],
  onFrame: (f: FrameAnalysis) => void,
): () => void {
  const buf = new Float32Array(analyser.fftSize);
  const sampleRate = analyser.context.sampleRate;
  let warned = false;
  const id = setInterval(() => {
    try {
      analyser.getFloatTimeDomainData(buf);
      onFrame(analyzeFrame(buf, sampleRate, performance.now(), getNotes()));
    } catch (err) {
      if (!warned) {
        warned = true;
        console.warn('Pianota: analiz karesi atlandı', err);
      }
    }
  }, 50);
  return () => clearInterval(id);
}

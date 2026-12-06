import { describe, it, expect } from 'vitest';
import { buildSteps } from '../src/practice/steps';
import { scheduleTones } from '../src/audio/listen';

describe('scheduleTones', () => {
  it('her nota için zaman, süre ve frekans üretir', () => {
    const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 120, right: 'A4/1 r/1 A4/2', left: 'A2/4' }, 'both');
    const tones = scheduleTones(steps, 120);
    expect(tones).toHaveLength(3);
    expect(tones.map((t) => t.at)).toEqual([0, 0, 1]);
    expect(tones.find((t) => t.freq === 110)!.dur).toBeCloseTo(1.8);
    expect(tones.filter((t) => Math.abs(t.freq - 440) < 1e-9)[1].dur).toBeCloseTo(0.9);
  });
});

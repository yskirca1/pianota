import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildSteps } from '../src/practice/steps';
import { playSteps, scheduleTones } from '../src/audio/listen';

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

type FakeOsc = {
  type: string;
  frequency: { setValueAtTime(): void };
  connect(n: unknown): unknown;
  start(t: number): void;
  stop(t?: number): void;
  stopAt?: number;
  onended: (() => void) | null;
};

function makeFakeAudioContext() {
  const oscillators: FakeOsc[] = [];
  const close = vi.fn(() => Promise.resolve());
  class FakeAudioContext {
    currentTime = 0;
    destination = {};
    close = close;
    resume() {
      return Promise.resolve();
    }
    createOscillator(): FakeOsc {
      const osc: FakeOsc = {
        type: '',
        frequency: { setValueAtTime() {} },
        connect(n) {
          return n;
        },
        start() {},
        stop(t?: number) {
          osc.stopAt = t;
        },
        onended: null,
      };
      oscillators.push(osc);
      return osc;
    }
    createGain() {
      const gain = {
        gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
        connect(n: unknown) {
          return n;
        },
      };
      return gain;
    }
  }
  return { FakeAudioContext, oscillators, close };
}

describe('playSteps', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 120, right: 'A4/1 r/1 A4/2', left: 'A2/4' }, 'both');

  it('doğal bitişte bağlamı kapatır ve onEnd bir kez çağrılır', () => {
    const { FakeAudioContext, oscillators, close } = makeFakeAudioContext();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('window', globalThis);
    const onEnd = vi.fn();
    playSteps(steps, 120, onEnd);
    const last = oscillators.reduce((a, b) => ((b.stopAt ?? 0) > (a.stopAt ?? 0) ? b : a));
    last.onended?.();
    last.onended?.();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('erken stop bağlamı kapatır, onEnd çağırmaz, ikinci stop zararsız', () => {
    const { FakeAudioContext, oscillators, close } = makeFakeAudioContext();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.stubGlobal('window', globalThis);
    const onEnd = vi.fn();
    const stop = playSteps(steps, 120, onEnd);
    stop();
    stop();
    oscillators.forEach((o) => o.onended?.());
    expect(close).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
  });
});

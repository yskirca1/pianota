import { describe, expect, test } from 'vitest';
import { DeadInputWatch, DEAD_INPUT_MS } from '../src/audio/deadInput';
import { micIsDead, type MicHandle } from '../src/audio/mic';

describe('DeadInputWatch', () => {
  test('rms exactly 0 for more than 1 s -> dead', () => {
    const w = new DeadInputWatch();
    expect(DEAD_INPUT_MS).toBe(1000);
    expect(w.push(0, 0, true)).toBe(false);
    expect(w.push(1000, 0, true)).toBe(false);
    expect(w.push(1025, 0, true)).toBe(true);
  });

  test('a context that is not running counts as dead input', () => {
    const w = new DeadInputWatch();
    w.push(0, 0.02, false);
    expect(w.push(1100, 0.02, false)).toBe(true);
  });

  test('any live frame resets the clock', () => {
    const w = new DeadInputWatch();
    w.push(0, 0, true);
    w.push(900, 0.01, true);
    expect(w.push(1500, 0, true)).toBe(false);
    expect(w.push(2501, 0, true)).toBe(true);
  });

  test('reset() forgets a dead stretch', () => {
    const w = new DeadInputWatch();
    w.push(0, 0, true);
    w.reset();
    expect(w.push(1500, 0, true)).toBe(false);
  });
});

describe('micIsDead', () => {
  const handle = (state: AudioContextState, ready: MediaStreamTrackState[]): MicHandle =>
    ({
      ctx: { state } as AudioContext,
      analyser: {} as AnalyserNode,
      stream: { getAudioTracks: () => ready.map((readyState) => ({ readyState })) } as unknown as MediaStream,
      stop() {},
    });

  test('live context and tracks -> reusable', () => {
    expect(micIsDead(handle('running', ['live']))).toBe(false);
    expect(micIsDead(handle('suspended', ['live']))).toBe(false); // resumable inside a tap
  });
  test('closed context -> dead', () => {
    expect(micIsDead(handle('closed', ['live']))).toBe(true);
  });
  test('an ended audio track -> dead', () => {
    expect(micIsDead(handle('running', ['ended']))).toBe(true);
    expect(micIsDead(handle('running', ['live', 'ended']))).toBe(true);
  });
});

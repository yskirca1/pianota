import type { Step } from '../practice/steps';
import { midiToFreq } from '../core/notes';

export type Tone = { at: number; dur: number; freq: number };

type PlannedTone = Tone & { gain: number };

const ATTACK = 0.01;
const RELEASE = 0.08;
const START_DELAY = 0.1;
const LEVEL = 0.2;

function planTones(steps: Step[], bpm: number): PlannedTone[] {
  const beat = 60 / bpm;
  const out: PlannedTone[] = [];
  for (const step of steps) {
    const gain = LEVEL / step.notes.length;
    for (const note of step.notes) {
      out.push({
        at: step.beat * beat,
        dur: note.beats * beat * 0.9,
        freq: midiToFreq(note.midi),
        gain,
      });
    }
  }
  return out;
}

/** Şarkının her notası için başlangıç (sn), süre (sn) ve frekans; adım ve nota sırasıyla. */
export function scheduleTones(steps: Step[], bpm: number): Tone[] {
  return planTones(steps, bpm).map(({ at, dur, freq }) => ({ at, dur, freq }));
}

/**
 * Şarkıyı kullanıcı dokunuşunda hoparlörden çalar. Kendi AudioContext'ini açar
 * (mikrofon bağlamından bağımsız). Dönen fonksiyon çalmayı durdurur ve bağlamı kapatır;
 * durdurma durumunda onEnd çağrılmaz.
 */
export function playSteps(steps: Step[], bpm: number, onEnd: () => void): () => void {
  const Ctor: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor();
  void ctx.resume();

  const t0 = ctx.currentTime + START_DELAY;
  const oscillators: OscillatorNode[] = [];
  let lastEnd = 0;

  for (const tone of planTones(steps, bpm)) {
    const start = t0 + tone.at;
    const end = start + tone.dur;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tone.freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(tone.gain, start + ATTACK);
    gain.gain.setValueAtTime(tone.gain, end);
    gain.gain.linearRampToValueAtTime(0, end + RELEASE);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(end + RELEASE);
    oscillators.push(osc);
    lastEnd = Math.max(lastEnd, end + RELEASE);
  }

  const endTimer = setTimeout(onEnd, Math.max(0, (lastEnd - ctx.currentTime) * 1000));
  let stopped = false;

  return () => {
    if (stopped) return;
    stopped = true;
    clearTimeout(endTimer);
    for (const osc of oscillators) {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    }
    void ctx.close();
  };
}

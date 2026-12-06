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

/** Son sesin bitmesinden sonra da bekleme payı; onended hiç gelmezse yedek zamanlayıcı. */
const FALLBACK_MS = 2000;

/**
 * Şarkıyı kullanıcı dokunuşunda hoparlörden çalar. Kendi AudioContext'ini açar
 * (mikrofon bağlamından bağımsız). Doğal bitişte bağlam kapatılır ve onEnd bir kez
 * çağrılır. Dönen fonksiyon çalmayı erken durdurur, bağlamı kapatır ve onEnd çağırmaz;
 * bitişten sonra veya tekrar çağrılınca no-op'tur.
 */
export function playSteps(steps: Step[], bpm: number, onEnd: () => void): () => void {
  const Ctor: typeof AudioContext =
    window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctor();
  void ctx.resume();

  const t0 = ctx.currentTime + START_DELAY;
  const oscillators: OscillatorNode[] = [];
  let lastEnd = 0;
  let lastOsc: OscillatorNode | null = null;

  for (const tone of planTones(steps, bpm)) {
    const start = t0 + tone.at;
    const end = start + tone.dur + RELEASE;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(tone.freq, start);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(tone.gain, start + ATTACK);
    gain.gain.setValueAtTime(tone.gain, start + tone.dur);
    gain.gain.linearRampToValueAtTime(0, start + tone.dur + RELEASE);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(end);
    oscillators.push(osc);
    if (end >= lastEnd) {
      lastEnd = end;
      lastOsc = osc;
    }
  }

  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /** Tek seferlik temizlik: zamanlayıcıyı, osilatörleri ve bağlamı kapatır. */
  const teardown = (): boolean => {
    if (done) return false;
    done = true;
    if (timer !== undefined) clearTimeout(timer);
    for (const osc of oscillators) {
      try {
        osc.stop();
      } catch {
        // already stopped
      }
    }
    void ctx.close();
    return true;
  };

  const finish = () => {
    if (teardown()) onEnd();
  };

  if (lastOsc) lastOsc.onended = finish;
  const remainingMs = Math.max(0, (lastEnd - ctx.currentTime) * 1000);
  timer = setTimeout(finish, remainingMs + FALLBACK_MS);

  return () => {
    teardown();
  };
}

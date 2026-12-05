import type { NotePresence } from './expected';
import type { DominantPitch } from './dominant';

export type FrameAnalysis = {
  timeMs: number;
  rms: number;
  presence: NotePresence[];
  dominant: DominantPitch | null;
};
export type Verdict = 'waiting' | 'correct' | 'wrong';
export type JudgeResult = { verdict: Verdict; octaveOff: boolean };

type Opts = {
  presentFrames: number;
  absentFrames: number;
  wrongFrames: number;
  chordWindowMs: number;
  wrongClarity: number;
};

type TargetState = {
  midi: number;
  needsReattack: boolean; // true until `absentFrames` silent frames seen
  absentRun: number;
  presentRun: number;
  hit: boolean;
  viaOctave: boolean;
};

const octaveEquivalent = (a: number, b: number) => (((a - b) % 12) + 12) % 12 === 0;

export class NoteJudge {
  private readonly o: Opts;
  private targets: TargetState[] = [];
  private previous: number[] = [];
  private firstHitMs: number | null = null;
  private done = false;
  private doneOctaveOff = false;
  private wrongMidi: number | null = null;
  private wrongRun = 0;
  private wrongFired = false;

  constructor(opts: Partial<Opts> = {}) {
    this.o = {
      presentFrames: 3,
      absentFrames: 2,
      wrongFrames: 6,
      chordWindowMs: 1000,
      wrongClarity: 0.9,
      ...opts,
    };
  }

  setTarget(expected: number[], previous: number[]): void {
    this.previous = [...previous];
    this.targets = expected.map((midi) => ({
      midi,
      needsReattack: previous.includes(midi),
      absentRun: 0,
      presentRun: 0,
      hit: false,
      viaOctave: false,
    }));
    this.firstHitMs = null;
    this.done = false;
    this.doneOctaveOff = false;
    this.wrongMidi = null;
    this.wrongRun = 0;
    this.wrongFired = false;
  }

  push(frame: FrameAnalysis): JudgeResult {
    if (this.done) return { verdict: 'correct', octaveOff: this.doneOctaveOff };

    // Chord window expired without completion: forget hits, count afresh.
    if (this.firstHitMs !== null && frame.timeMs - this.firstHitMs > this.o.chordWindowMs) {
      this.firstHitMs = null;
      for (const t of this.targets) {
        t.hit = false;
        t.viaOctave = false;
        t.presentRun = 0;
      }
    }

    for (const t of this.targets) {
      if (t.hit) continue;
      const p = frame.presence.find((x) => x.midi === t.midi);
      const heard = !!p && (p.present || p.octaveMatch);
      if (t.needsReattack) {
        t.absentRun = heard ? 0 : t.absentRun + 1;
        if (t.absentRun >= this.o.absentFrames) {
          t.needsReattack = false;
          t.presentRun = 0;
        }
        continue;
      }
      t.presentRun = heard ? t.presentRun + 1 : 0;
      if (t.presentRun >= this.o.presentFrames) {
        t.hit = true;
        t.viaOctave = !p!.present;
        if (this.firstHitMs === null) this.firstHitMs = frame.timeMs;
      }
    }

    const octaveOff = this.targets.some((t) => t.hit && t.viaOctave);
    if (this.targets.length > 0 && this.targets.every((t) => t.hit)) {
      this.done = true;
      this.doneOctaveOff = octaveOff;
      return { verdict: 'correct', octaveOff };
    }

    return { verdict: this.checkWrong(frame.dominant) ? 'wrong' : 'waiting', octaveOff };
  }

  private checkWrong(d: DominantPitch | null): boolean {
    if (!d || d.clarity < this.o.wrongClarity) {
      this.wrongMidi = null;
      this.wrongRun = 0;
      this.wrongFired = false;
      return false;
    }
    if (d.midi === this.wrongMidi) {
      this.wrongRun++;
    } else {
      this.wrongMidi = d.midi;
      this.wrongRun = 1;
      this.wrongFired = false;
    }
    if (this.wrongFired || this.wrongRun < this.o.wrongFrames) return false;
    const m = d.midi;
    if (this.targets.some((t) => octaveEquivalent(m, t.midi))) return false;
    if (this.previous.some((p) => octaveEquivalent(m, p))) return false;
    this.wrongFired = true;
    return true;
  }
}

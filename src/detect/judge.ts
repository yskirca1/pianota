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
  /** Calibrated heard range; a dominant pitch outside it is never "wrong". */
  heardRange?: { low: number; high: number };
  presentFrames: number;
  absentFrames: number;
  wrongFrames: number;
  chordWindowMs: number;
  wrongClarity: number;
  /**
   * Onset requirement (0 = off). A target counts as heard only after its own score
   * rises this many dB above the quietest score it had since setTarget. Steady room
   * sounds (mains hum, fans) sit on a note without rising, so they never count.
   * An octave match needs the input level to have jumped (×ONSET_RMS_RATIO) instead.
   */
  onsetRiseDb: number;
};

const ONSET_RMS_RATIO = 2;

type TargetState = {
  midi: number;
  needsReattack: boolean; // true until `absentFrames` silent frames seen
  absentRun: number;
  presentRun: number;
  hit: boolean;
  viaOctave: boolean;
  baseDb: number; // quietest score since setTarget (onset baseline)
};

const octaveEquivalent = (a: number, b: number) => (((a - b) % 12) + 12) % 12 === 0;

/**
 * Semitone offsets below a sounding note at which pitchy may report a stable
 * "missing fundamental" on dyads (sub-harmonics 2,3,4,5,6,7,8).
 */
const SUBHARMONIC_OFFSETS = [12, 19, 24, 28, 31, 34, 36];
const isSubharmonic = (m: number, of: number) => SUBHARMONIC_OFFSETS.includes(of - m);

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
  private minRms = Infinity;
  private levelJumped = false;

  constructor(opts: Partial<Opts> = {}) {
    this.o = {
      presentFrames: 3,
      absentFrames: 2,
      wrongFrames: 6,
      chordWindowMs: 1000,
      wrongClarity: 0.9,
      onsetRiseDb: 0,
      ...opts,
    };
  }

  setTarget(expected: number[], previous: number[]): void {
    this.previous = [...previous];
    this.targets = expected.map((midi) => ({
      midi,
      // The previous note (or its octave, which reads as an octave match) may
      // still be ringing: require it to fall silent before counting a hit.
      needsReattack: previous.some((p) => p === midi || Math.abs(p - midi) === 12),
      absentRun: 0,
      presentRun: 0,
      hit: false,
      viaOctave: false,
      baseDb: Infinity,
    }));
    this.minRms = Infinity;
    this.levelJumped = false;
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

    const rise = this.o.onsetRiseDb;
    if (rise > 0) {
      if (frame.rms >= ONSET_RMS_RATIO * this.minRms) this.levelJumped = true;
      this.minRms = Math.min(this.minRms, frame.rms);
    }

    for (const t of this.targets) {
      if (t.hit) continue;
      const p = frame.presence.find((x) => x.midi === t.midi);
      let heard = !!p && (p.present || p.octaveMatch);
      if (rise > 0) {
        const score = p && Number.isFinite(p.scoreDb) ? p.scoreDb : 0;
        if (heard && p!.present) heard = score >= t.baseDb + rise;
        else if (heard) heard = this.levelJumped;
        if (t.presentRun === 0) t.baseDb = Math.min(t.baseDb, score);
      }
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
    const r = this.o.heardRange;
    if (r && (m < r.low || m > r.high)) return false;
    const related = [...this.targets.map((t) => t.midi), ...this.previous];
    if (related.some((n) => octaveEquivalent(m, n) || isSubharmonic(m, n))) return false;
    this.wrongFired = true;
    return true;
  }
}

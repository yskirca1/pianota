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
   * Note rise (0 = off): the target (or, for an octave match, its octave) must reach
   * this many dB above the quietest level it had since setTarget. Steady sounds that
   * sit on a note (mains hum) never rise.
   */
  onsetRiseDb: number;
  /**
   * Press detection (0 = off): the overall input level must jump this many dB above
   * its LOUDEST level 100–300 ms earlier before anything counts. One frequency bin
   * flickers in room noise, but the total level does not double without a key press.
   */
  levelRiseDb: number;
  /**
   * Let the pitch detector decide (default off). A single target counts only when the
   * clear pitch heard is the target (or its octave): a wrong key reads as that key,
   * whatever the spectrum shows at the target. For chords, and for a single target
   * while earlier notes are still held (`sounding`, which may dominate the pitch), a
   * clear pitch unrelated to every target and held note vetoes the spectral match.
   */
  pitchDecides: boolean;
};

/** Onset compares the current level with frames ONSET_GAP..ONSET_SPAN back. */
const ONSET_GAP = 4;
const ONSET_SPAN = 12;

/** True when `now` is ≥ rise dB above the max of the older history entries (frame-level onset). */
function isOnset(history: number[], now: number, rise: number): boolean {
  const older = history.slice(0, Math.max(0, history.length - (ONSET_GAP - 1)));
  if (older.length < 3 || !Number.isFinite(now)) return false; // no history yet / nothing heard
  return now >= Math.max(...older) + rise;
}

type TargetState = {
  midi: number;
  needsReattack: boolean; // true until `absentFrames` silent frames seen
  absentRun: number;
  presentRun: number;
  hit: boolean;
  viaOctave: boolean;
  minOwn: number; // quietest own level since setTarget
  minOct: number; // quietest octave-partner level since setTarget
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
  private sounding: number[] = [];
  private firstHitMs: number | null = null;
  private done = false;
  private doneOctaveOff = false;
  private wrongMidi: number | null = null;
  private wrongRun = 0;
  private wrongFired = false;
  private rmsHist: number[] = [];
  private pressed = false; // a press (level onset) was seen for this target

  constructor(opts: Partial<Opts> = {}) {
    this.o = {
      presentFrames: 3,
      absentFrames: 2,
      wrongFrames: 6,
      chordWindowMs: 1000,
      wrongClarity: 0.9,
      onsetRiseDb: 0,
      levelRiseDb: 0,
      pitchDecides: false,
      ...opts,
    };
  }

  /**
   * `sounding`: notes struck earlier that are still held (e.g. a long bass under the
   * melody). They are expected background: never "wrong", and they don't veto.
   */
  setTarget(expected: number[], previous: number[], sounding: number[] = []): void {
    this.previous = [...previous];
    this.sounding = [...sounding];
    this.targets = expected.map((midi) => ({
      midi,
      // The previous note (or its octave, which reads as an octave match) may
      // still be ringing: require it to fall silent before counting a hit.
      needsReattack: previous.some((p) => p === midi || Math.abs(p - midi) === 12),
      absentRun: 0,
      presentRun: 0,
      hit: false,
      viaOctave: false,
      minOwn: Infinity,
      minOct: Infinity,
    }));
    this.rmsHist = [];
    this.pressed = false;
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
    if (this.o.levelRiseDb > 0) {
      const levelDb = 20 * Math.log10(Math.max(frame.rms, 1e-9));
      if (!this.pressed && isOnset(this.rmsHist, levelDb, this.o.levelRiseDb)) this.pressed = true;
      this.rmsHist.push(levelDb);
      if (this.rmsHist.length > ONSET_SPAN) this.rmsHist.shift();
    }
    const pressedOk = this.o.levelRiseDb <= 0 || this.pressed;
    const d = frame.dominant;
    const clear = !!d && d.clarity >= this.o.wrongClarity;
    // A held note may dominate the pitch, so with one sounding the spectrum decides.
    const byPitch = this.o.pitchDecides && this.targets.length === 1 && this.sounding.length === 0;
    // Chords / held notes: a clear pitch that belongs to none of the targets or held
    // notes means another key.
    const vetoed =
      this.o.pitchDecides &&
      !byPitch &&
      clear &&
      ![...this.targets.map((t) => t.midi), ...this.sounding].some(
        (n) => octaveEquivalent(d!.midi, n) || isSubharmonic(d!.midi, n),
      );

    for (const t of this.targets) {
      if (t.hit) continue;
      const p = frame.presence.find((x) => x.midi === t.midi);
      let heard: boolean;
      let viaOctave: boolean;
      if (byPitch) {
        heard = pressedOk && clear && octaveEquivalent(d!.midi, t.midi);
        viaOctave = heard && d!.midi !== t.midi;
      } else {
        heard = !!p && (p.present || p.octaveMatch) && pressedOk && !vetoed;
        viaOctave = heard && !p!.present;
      }
      if (rise > 0 && !byPitch) {
        const own = p ? p.levelDb : -Infinity;
        const oct = p ? p.octaveLevelDb : -Infinity;
        if (heard) heard = p!.present ? own >= t.minOwn + rise : oct >= t.minOct + rise;
        if (t.presentRun === 0) {
          // Quiet level before the press; -Infinity (not detected at all) counts as the floor.
          t.minOwn = Math.min(t.minOwn, Number.isFinite(own) ? own : t.minOwn);
          t.minOct = Math.min(t.minOct, Number.isFinite(oct) ? oct : t.minOct);
        }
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
        t.viaOctave = viaOctave;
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
    const related = [...this.targets.map((t) => t.midi), ...this.previous, ...this.sounding];
    if (related.some((n) => octaveEquivalent(m, n) || isSubharmonic(m, n))) return false;
    this.wrongFired = true;
    return true;
  }
}

import type { NotePresence } from './expected';
import type { DominantPitch } from './dominant';

export type FrameAnalysis = {
  timeMs: number;
  rms: number;
  /** Level of the newest 16 ms (re-attack detection); falls back to `rms` when absent. */
  recentRms?: number;
  /** Quietest 16 ms block in the newest ~37 ms (catches a gap between frames); defaults to recentRms. */
  dipRms?: number;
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
   * Press detection (0 = off). Nothing counts until a key press was seen after
   * setTarget. A press is any of:
   * - the overall level jumps this many dB above its LOUDEST level 100–300 ms earlier
   *   (a note out of silence);
   * - an attack: the newest 16 ms level rises ATTACK_DB within ~50 ms, and that attack
   *   came after the previous step's note started (a key struck again, also the same
   *   note, even before the previous step was accepted). Piano and org voices only fade
   *   while a key is held, so a rise means a new strike;
   * - the clearly heard pitch changes to another pitch class (legato: next key pressed
   *   before the previous one is released).
   * Room noise and hum do none of these; acceptance still needs the target itself.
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
  /**
   * With `pitchDecides`: the clarity a pitch matching the target needs (default
   * `wrongClarity`). A real note under a ringing neighbour often reads 0.8–0.9.
   */
  matchClarity: number;
  /**
   * With `pitchDecides` (default off): when the pitch detector gives no usable answer
   * (unclear, silent, or a "missing fundamental" artifact of two notes ringing
   * together), the spectrum decides: the target's own fundamental must be present and
   * have risen `onsetRiseDb` within the last 250 ms. A clear pitch of another key still
   * says no. That own rise also counts as the press (a soft key under a louder tail).
   */
  spectralFallback: boolean;
};

/** Onset compares the current level with frames ONSET_GAP..ONSET_SPAN back. */
const ONSET_GAP = 4;
const ONSET_SPAN = 12;

/** True when `now` is ≥ rise dB above the max of the older history entries (frame-level onset). */
/**
 * Attack: newest-16-ms level at least this many dB above the quietest 16 ms of the last
 * ATTACK_LOOKBACK frames. A fast re-press over a ringing piano tail rises only a few dB.
 */
const ATTACK_DB = 3;
const ATTACK_LOOKBACK = 3;
// One strike is one attack: it is counted on the frame the rise begins (edge), so a
// rise spread over several frames never counts twice. Noise flickers may make attacks
// in silence, but nothing is accepted without the target pitch itself.
/** Per-note onset window: the target's own level must rise within this many frames (250 ms). */
const OWN_ONSET_FRAMES = 10;
/** Below this overall level the spectral fallback stays off (matches the pitch detector's silence gate). */
const SOUNDING_RMS = 0.002;
/** A clear pitch older than this no longer counts as the previous pitch for legato. */
const PITCH_MEMORY_MS = 400;

function isOnset(history: number[], now: number, rise: number): boolean {
  const older = history.slice(0, Math.max(0, history.length - (ONSET_GAP - 1)));
  if (older.length < 3 || !Number.isFinite(now)) return false; // no history yet / nothing heard
  return now >= Math.max(...older) + rise;
}

type TargetState = {
  midi: number;
  needsReattack: boolean; // until a re-attack after setTarget, or `absentFrames` silent frames
  absentRun: number;
  presentRun: number;
  hit: boolean;
  viaOctave: boolean;
  startMs: number; // when the current run of being heard began (the note's start)
  minOwn: number; // quietest own level since setTarget
  minOct: number; // quietest octave-partner level since setTarget
  graceUsed: boolean;
  ownHist: number[]; // own level over the last OWN_ONSET_FRAMES frames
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
  private pressed = false; // a press was seen since setTarget
  // Continuous across setTarget (the audio is): attack detection.
  private levelHist: number[] = []; // quietest-16-ms levels of the last ATTACK_LOOKBACK frames
  private rising = false; // the attack condition held on the previous frame
  private attackMs = -Infinity; // time of the latest attack
  private lastFrameMs = -Infinity;
  private stepStartMs = -Infinity; // when the step just completed started sounding
  private afterMs = -Infinity; // attacks after this count as a press for the current target
  // Kept across setTarget: the pitch is continuous, only changes after setTarget count.
  private lastClear: { midi: number; t: number } | null = null;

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
      spectralFallback: false,
      ...opts,
      matchClarity: opts.matchClarity ?? opts.wrongClarity ?? 0.9,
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
      startMs: Infinity,
      minOwn: Infinity,
      minOct: Infinity,
      ownHist: [],
      graceUsed: false,
    }));
    this.rmsHist = [];
    this.pressed = false;
    // After a completed step, any attack after that step's note began is a new press
    // (fast playing: the next strike may come before the step was accepted). After a
    // reset (navigation, retry, resume) only attacks from now on count.
    this.afterMs = this.done ? this.stepStartMs : this.lastFrameMs;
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
    // Attack detection on the newest 16 ms (continuous across steps).
    const recentDb = 20 * Math.log10(Math.max(frame.recentRms ?? frame.rms, 1e-9));
    const dipDb = 20 * Math.log10(Math.max(frame.dipRms ?? frame.recentRms ?? frame.rms, 1e-9));
    const floor = Math.min(dipDb, ...this.levelHist);
    const rising = recentDb >= floor + ATTACK_DB;
    if (rising && !this.rising) this.attackMs = frame.timeMs; // the rise begins: one strike
    this.rising = rising;
    this.levelHist.push(dipDb);
    if (this.levelHist.length > ATTACK_LOOKBACK) this.levelHist.shift();
    this.lastFrameMs = frame.timeMs;
    const reattack = this.attackMs > this.afterMs;
    if (this.o.levelRiseDb > 0 && reattack) this.pressed = true;
    const pressedOk = this.o.levelRiseDb <= 0 || this.pressed;
    const d = frame.dominant;
    const clear = !!d && d.clarity >= this.o.wrongClarity;
    // Legato: the clear pitch moved to another pitch class (an octave flicker is not a press).
    if (clear) {
      const prev = this.lastClear;
      if (this.o.levelRiseDb > 0 && prev && frame.timeMs - prev.t <= PITCH_MEMORY_MS && !octaveEquivalent(prev.midi, d!.midi))
        this.pressed = true;
      this.lastClear = { midi: d!.midi, t: frame.timeMs };
    }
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
      const own = p ? p.levelDb : -Infinity;
      const oct = p ? p.octaveLevelDb : -Infinity;
      if (byPitch) {
        const match = !!d && d.clarity >= this.o.matchClarity && octaveEquivalent(d.midi, t.midi);
        // Two notes ringing together (the previous one's tail under the new one) can
        // read as a clear, very low "missing fundamental" pitch: not a key.
        const artifact = !!d && [t.midi, ...this.previous].some((n) => isSubharmonic(d.midi, n));
        // The target's own fundamental rising out of its quiet level is a press of that
        // key too (per-note onset): a soft note under a louder ringing tail barely moves
        // the overall level. Recent rise only: a slow drift in fading tails is not a press.
        const ownRose =
          this.o.spectralFallback && !!p && p.present && t.ownHist.length > 0 && own >= Math.min(...t.ownHist) + rise;
        if (Number.isFinite(own)) t.ownHist.push(own);
        if (t.ownHist.length > OWN_ONSET_FRAMES) t.ownHist.shift();
        if (match) {
          heard = pressedOk || ownRose;
          viaOctave = heard && d!.midi !== t.midi;
        } else {
          // Something must be sounding: in near silence a fading neighbour's leakage
          // can look like the target.
          heard = ownRose && Math.min(frame.rms, frame.recentRms ?? frame.rms) >= SOUNDING_RMS && (!clear || artifact);
          viaOctave = false;
        }
      } else {
        heard = !!p && (p.present || p.octaveMatch) && pressedOk && !vetoed;
        viaOctave = heard && !p!.present;
        if (heard && rise > 0) heard = p!.present ? own >= t.minOwn + rise : oct >= t.minOct + rise;
      }
      if (rise > 0) {
        if (t.presentRun === 0) {
          // Quiet level before the press; -Infinity (not detected at all) counts as the floor.
          t.minOwn = Math.min(t.minOwn, Number.isFinite(own) ? own : t.minOwn);
          t.minOct = Math.min(t.minOct, Number.isFinite(oct) ? oct : t.minOct);
        }
      }
      if (t.needsReattack) {
        t.absentRun = heard ? 0 : t.absentRun + 1;
        if (reattack || t.absentRun >= this.o.absentFrames) {
          t.needsReattack = false;
          t.presentRun = 0;
        }
        continue;
      }
      // One unheard frame inside a run is forgiven (a flicker of the pitch detector).
      if (heard) {
        t.presentRun++;
        t.graceUsed = false;
      } else if (t.presentRun > 0 && !t.graceUsed) {
        t.graceUsed = true;
      } else {
        t.presentRun = 0;
        t.graceUsed = false;
      }
      if (t.presentRun === 1) t.startMs = frame.timeMs;
      if (t.presentRun >= this.o.presentFrames) {
        t.hit = true;
        t.viaOctave = viaOctave;
        if (this.firstHitMs === null) this.firstHitMs = frame.timeMs;
      }
    }

    const octaveOff = this.targets.some((t) => t.hit && t.viaOctave);
    if (this.targets.length > 0 && this.targets.every((t) => t.hit)) {
      this.done = true;
      this.stepStartMs = Math.min(...this.targets.map((t) => t.startMs));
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




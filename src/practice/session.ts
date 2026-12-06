import type { Step } from './steps';

export type Mode = 'wait' | 'rhythm';
export type StepState = 'pending' | 'active' | 'hit' | 'missed';
export type SessionView = {
  index: number;
  beat: number;
  states: StepState[];
  finished: boolean;
};
export type SessionResult = { total: number; hit: number; firstTry: number; accuracy: number; stars: 0 | 1 | 2 | 3 };

const LEAD_IN_BEATS = 2;
const WINDOW_BEFORE_MS = 200;
const WINDOW_AFTER_MS = 400;
const EASE_MS = 250;

export class PracticeSession {
  private readonly msPerBeat: number;
  private states: StepState[];
  private index = 0;
  private wrongOnCurrent = false;
  /** Per step: 0 = no credit, 1 = hit, 2 = hit on the first try. Per step so back() can undo it. */
  private credit: (0 | 1 | 2)[];
  // rhythm clock
  private pausedTotal = 0;
  private pausedAt: number | null = null;
  // wait-mode easing
  private easeFromBeat = 0;
  private easeStartMs = -Infinity;

  constructor(
    private readonly steps: Step[],
    private readonly mode: Mode,
    bpm: number,
    private readonly startMs: number,
  ) {
    this.msPerBeat = 60000 / bpm;
    this.states = steps.map((_, i) => (i === 0 ? 'active' : 'pending'));
    this.credit = steps.map(() => 0);
    this.easeFromBeat = steps.length ? steps[0].beat : 0;
  }

  target(): { notes: number[]; previous: number[] } | null {
    if (this.index >= this.steps.length) return null;
    return {
      notes: this.steps[this.index].notes.map((n) => n.midi),
      previous: this.index > 0 ? this.steps[this.index - 1].notes.map((n) => n.midi) : [],
    };
  }

  onCorrect(nowMs: number): void {
    if (this.index >= this.steps.length) return;
    if (this.mode === 'rhythm') {
      if (this.pausedAt !== null) return;
      const t = this.clock(nowMs);
      const stepT = this.stepClock(this.index);
      if (t < stepT - WINDOW_BEFORE_MS || t > stepT + WINDOW_AFTER_MS) return;
      this.advance('hit', true);
    } else {
      const fromBeat = this.steps[this.index].beat;
      this.advance('hit', !this.wrongOnCurrent);
      this.easeFromBeat = fromBeat;
      this.easeStartMs = nowMs;
    }
  }

  /**
   * Rhythm mode: the active step's timing window in the caller's clock (same as nowMs),
   * given the pauses so far. Null in wait mode, while paused, or when finished.
   */
  stepWindow(): { openMs: number; closeMs: number } | null {
    if (this.mode !== 'rhythm' || this.pausedAt !== null || this.index >= this.steps.length) return null;
    const at = this.startMs + this.pausedTotal + this.stepClock(this.index);
    return { openMs: at - WINDOW_BEFORE_MS, closeMs: at + WINDOW_AFTER_MS };
  }

  /**
   * Wait mode: go back one step (e.g. a step was accepted by mistake). The reopened
   * step loses its credit and must be played again. Returns false if not possible.
   */
  back(nowMs: number): boolean {
    if (this.mode !== 'wait' || this.index === 0) return false;
    const fromBeat = this.beatAt(nowMs);
    if (this.index < this.steps.length) this.states[this.index] = 'pending';
    this.index--;
    this.states[this.index] = 'active';
    this.credit[this.index] = 0;
    this.wrongOnCurrent = false;
    this.easeFromBeat = fromBeat;
    this.easeStartMs = nowMs;
    return true;
  }

  /** Wait mode: skip the active step; it counts as missed. Returns false if not possible. */
  skip(nowMs: number): boolean {
    if (this.mode !== 'wait' || this.index >= this.steps.length) return false;
    const fromBeat = this.steps[this.index].beat;
    this.advance('missed', false);
    this.easeFromBeat = fromBeat;
    this.easeStartMs = nowMs;
    return true;
  }

  onWrong(): void {
    if (this.mode === 'wait') this.wrongOnCurrent = true;
  }

  tick(nowMs: number): SessionView {
    if (this.mode === 'rhythm') {
      const t = this.clock(nowMs);
      while (this.index < this.steps.length && t > this.stepClock(this.index) + WINDOW_AFTER_MS) {
        this.advance('missed', false);
      }
    }
    return { index: this.index, beat: this.beatAt(nowMs), states: [...this.states], finished: this.index >= this.steps.length };
  }

  pause(nowMs: number): void {
    if (this.mode !== 'rhythm' || this.pausedAt !== null) return;
    this.pausedAt = nowMs;
  }

  resume(nowMs: number): void {
    if (this.mode !== 'rhythm' || this.pausedAt === null) return;
    this.pausedTotal += nowMs - this.pausedAt;
    this.pausedAt = null;
  }

  result(): SessionResult {
    const total = this.steps.length;
    const hit = this.credit.filter((c) => c > 0).length;
    const firstTry = this.mode === 'wait' ? this.credit.filter((c) => c === 2).length : hit;
    const accuracy = total ? firstTry / total : 0;
    const stars = accuracy >= 0.95 ? 3 : accuracy >= 0.8 ? 2 : accuracy >= 0.6 ? 1 : 0;
    return { total, hit, firstTry, accuracy, stars };
  }

  private advance(state: 'hit' | 'missed', firstTry: boolean): void {
    this.states[this.index] = state;
    this.credit[this.index] = state === 'hit' ? (firstTry ? 2 : 1) : 0;
    this.index++;
    this.wrongOnCurrent = false;
    if (this.index < this.steps.length) this.states[this.index] = 'active';
  }

  /** Elapsed rhythm-clock ms since start, excluding paused time. */
  private clock(nowMs: number): number {
    const now = this.pausedAt ?? nowMs;
    return now - this.startMs - this.pausedTotal;
  }

  private stepClock(i: number): number {
    return (this.steps[i].beat + LEAD_IN_BEATS) * this.msPerBeat;
  }

  private beatAt(nowMs: number): number {
    if (this.mode === 'rhythm') return this.clock(nowMs) / this.msPerBeat - LEAD_IN_BEATS;
    const target = this.index < this.steps.length ? this.steps[this.index].beat : this.easeFromBeat;
    const p = Math.min(1, Math.max(0, (nowMs - this.easeStartMs) / EASE_MS));
    return this.easeFromBeat + (target - this.easeFromBeat) * p;
  }
}

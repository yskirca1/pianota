const MIN_ONSET_RMS = 0.01;
const JUMP_RATIO = 3;

/**
 * Finds when a key press starts from the input level: the first frame whose RMS is
 * at least 3× the quietest level seen since `reset()` (and loud enough to be a note).
 * Used to measure press → green latency on the real device.
 */
export class OnsetTracker {
  private minRms = Infinity;
  private onsetMs: number | null = null;

  reset(): void {
    this.minRms = Infinity;
    this.onsetMs = null;
  }

  push(timeMs: number, rms: number): void {
    if (this.onsetMs !== null) return;
    if (rms >= MIN_ONSET_RMS && rms >= JUMP_RATIO * this.minRms) {
      this.onsetMs = timeMs;
      return;
    }
    this.minRms = Math.min(this.minRms, rms);
  }

  get onset(): number | null {
    return this.onsetMs;
  }
}

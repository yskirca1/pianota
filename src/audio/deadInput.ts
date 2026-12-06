/** Dead input (RMS exactly 0 or AudioContext not running) for longer than this pauses the screen. */
export const DEAD_INPUT_MS = 1000;

/** Tracks how long the mic input has been dead; `push` says when to pause. */
export class DeadInputWatch {
  private since: number | null = null;

  /** True once the input has been dead for more than DEAD_INPUT_MS. */
  push(timeMs: number, rms: number, running: boolean): boolean {
    if (rms !== 0 && running) {
      this.since = null;
      return false;
    }
    this.since ??= timeMs;
    return timeMs - this.since > DEAD_INPUT_MS;
  }

  reset(): void {
    this.since = null;
  }
}

export const DEAD_INPUT_TEXT =
  'Mikrofon sesi gelmiyor. Mikrofonu kapatan bir şey olmadığından emin ol, sonra Devam’a dokun.';

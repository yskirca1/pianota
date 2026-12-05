import type { DominantPitch } from '../detect/dominant';

/** Reports a MIDI note once the same pitch is heard clearly for `frames` consecutive frames. */
export class StableNote {
  private midi: number | null = null;
  private run = 0;

  constructor(
    private readonly frames = 6,
    private readonly minClarity = 0.9,
  ) {}

  push(d: DominantPitch | null): number | null {
    if (!d || d.clarity < this.minClarity) {
      this.reset();
      return null;
    }
    if (d.midi === this.midi) this.run++;
    else {
      this.midi = d.midi;
      this.run = 1;
    }
    return this.run >= this.frames ? this.midi : null;
  }

  reset(): void {
    this.midi = null;
    this.run = 0;
  }
}

/**
 * True once the held (accepted) pitch has been gone for `frames` consecutive
 * frames: no pitch, an unclear one (clarity < minClarity) or a different midi.
 * Unlike waiting for dominant === null, this cannot stall on room noise.
 */
export class ReleaseWait {
  private held: number | null = null;
  private run = 0;

  constructor(
    private readonly frames = 3,
    private readonly minClarity = 0.9,
  ) {}

  push(d: DominantPitch | null): boolean {
    const holding = !!d && d.clarity >= this.minClarity && d.midi === this.held;
    this.run = holding ? 0 : this.run + 1;
    return this.run >= this.frames;
  }

  /** Starts waiting for `held` to be released. */
  reset(held: number | null = null): void {
    this.held = held;
    this.run = 0;
  }
}

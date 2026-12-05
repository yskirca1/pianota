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

/** True once no pitch (dominant === null) has been heard for `frames` consecutive frames. */
export class SilenceWait {
  private run = 0;

  constructor(private readonly frames = 3) {}

  push(d: DominantPitch | null): boolean {
    this.run = d === null ? this.run + 1 : 0;
    return this.run >= this.frames;
  }

  reset(): void {
    this.run = 0;
  }
}

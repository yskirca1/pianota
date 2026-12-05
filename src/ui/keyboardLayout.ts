import { isBlackKey } from '../core/notes';

export type KeyRect = { midi: number; black: boolean; x: number; w: number };

const BLACK_W = 0.6;

/** Key geometry in white-key-width units; black keys are centered on the boundary of the white keys around them. */
export function keyboardLayout(low: number, high: number): KeyRect[] {
  const keys: KeyRect[] = [];
  let whites = 0;
  for (let midi = low; midi <= high; midi++) {
    if (isBlackKey(midi)) {
      keys.push({ midi, black: true, x: whites - BLACK_W / 2, w: BLACK_W });
    } else {
      keys.push({ midi, black: false, x: whites, w: 1 });
      whites++;
    }
  }
  return keys;
}

/** Start x (white-key units) of a strip `stripW` wide: centered on the marked keys if they fit, else keeping the lowest mark visible. */
export function stripStart(keys: KeyRect[], marked: Iterable<number>, stripW: number): number {
  const set = new Set(marked);
  const ms = keys.filter((k) => set.has(k.midi));
  const total = keys.filter((k) => !k.black).length;
  const maxStart = Math.max(0, total - stripW);
  if (ms.length === 0) return 0;
  const minX = Math.min(...ms.map((k) => k.x));
  const maxX = Math.max(...ms.map((k) => k.x + k.w));
  const start = maxX - minX <= stripW ? (minX + maxX) / 2 - stripW / 2 : minX - 0.5;
  return Math.max(0, Math.min(maxStart, start));
}

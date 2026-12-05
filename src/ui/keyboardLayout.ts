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

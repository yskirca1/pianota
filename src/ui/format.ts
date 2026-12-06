/** "★★☆" for 0–3 stars. */
export function starText(stars: number): string {
  const n = Math.max(0, Math.min(3, Math.round(stars)));
  return '★'.repeat(n) + '☆'.repeat(3 - n);
}

/** "%87" (Turkish puts the sign first). */
export function percentText(accuracy: number): string {
  return `%${Math.round(accuracy * 100)}`;
}

/**
 * Octave hint for a correct-but-wrong-octave press: compares the last clearly heard
 * pitch with the target note of the same pitch class. Null if it can't tell.
 */
export function octaveHint(heard: number | null, targets: number[]): string | null {
  if (heard === null) return null;
  const t = targets.find((m) => m !== heard && (((heard - m) % 12) + 12) % 12 === 0);
  if (t === undefined) return null;
  return heard > t ? 'Bir üst tuş grubunda çaldın' : 'Bir alt tuş grubunda çaldın';
}

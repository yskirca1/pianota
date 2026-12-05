const NAMES_TR = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const BLACK = new Set([1, 3, 6, 8, 10]);

const mod12 = (n: number): number => ((n % 12) + 12) % 12;

/** MIDI note number to frequency in Hz (A4 = 69 = 440 Hz, equal temperament). */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Frequency in Hz to fractional MIDI note number. */
export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

/** Turkish (fixed-do) note name, without octave. */
export function noteNameTr(midi: number): string {
  return NAMES_TR[mod12(Math.round(midi))];
}

/** Note name with octave number (scientific pitch: MIDI 60 = Do4). */
export function noteLabelTr(midi: number): string {
  const m = Math.round(midi);
  return `${noteNameTr(m)}${Math.floor(m / 12) - 1}`;
}

export function isBlackKey(midi: number): boolean {
  return BLACK.has(mod12(Math.round(midi)));
}

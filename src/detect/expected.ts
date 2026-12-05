import { midiToFreq } from '../core/notes';
import type { Spectrum } from './spectrum';

export type NotePresence = {
  midi: number;
  present: boolean;
  octaveMatch: boolean;
  /** Raw score: peak dB near f0 minus the effective floor (max(floorDb, maxDb − 60)). */
  scoreDb: number;
  /** Absolute peak level (dB) at the note's own fundamental. */
  levelDb: number;
  /** Absolute level of the louder octave neighbour (midi ± 12). */
  octaveLevelDb: number;
};

export type ExpectedResult = { notes: NotePresence[]; allPresent: boolean };

/** Peak search half-width in cents (widened to at least one bin, see binWindow). */
const WINDOW_CENTS = 40;
/** Minimum raw score (dB over floor) for a candidate to be accepted. */
const MIN_SCORE_DB = 15;
/** Required margin over each non-expected ±1 semitone neighbour. */
const NEIGHBOUR_MARGIN_DB = 3;
/** Neighbour comparison uses the lowest harmonic (1..4) at or above this frequency. */
const NEIGHBOUR_MIN_HZ = 200;
const NEIGHBOUR_MAX_HARMONIC = 4;
/** Harmonics of accepted lower notes checked for coincidence with a candidate. */
const SIEVE_MIN_HARMONIC = 2;
const SIEVE_MAX_HARMONIC = 6;
/** Candidate must exceed the predicted harmonic level by this much. */
const SIEVE_MARGIN_DB = 6;
/** Fallback drop below harmonic h−1 when neither neighbour harmonic is usable. */
const SIEVE_FALLBACK_DROP_DB = 3;
/** A neighbour harmonic this far below the other one is treated as absent. */
const SIEVE_ABSENT_GAP_DB = 20;
/**
 * Sub-harmonic offsets (semitones) always added as candidates for each expected
 * note, so a lower note whose harmonic h = 2..6 lands on it can be sieved:
 * −12 (h2), −19 (h3), −24 (h4), −28 (h5), −31 (h6).
 */
/**
 * Usable dynamic range below the loudest bin. The effective floor for scoring
 * is max(floorDb, maxDb − this): on very clean input the median floor sits far
 * below window leakage, which would otherwise let a note with no energy at its
 * own fundamental (only leakage) pass the 15 dB fundamental check.
 */
const DYNAMIC_RANGE_DB = 60;

/**
 * Prominence: a note counts only if its peak is within this many dB of the loudest
 * component in the spectrum. A pressed key is among the loudest sounds; room noise at
 * the target frequency while another key sounds is far below it. Exported for tuning.
 */
export const TUNING = { prominenceDb: 25 };
const SUBHARMONIC_OFFSETS = [12, 19, 24, 28, 31];
/** Harmonics of expected notes considered when screening neighbours (R5). */
const EXPECTED_SERIES_MAX_HARMONIC = 6;

/** Frequency search range: max(±40 cents, ±1 bin) around f. */
function binWindow(spec: Spectrum, f: number): [number, number] {
  const r = Math.pow(2, WINDOW_CENTS / 1200);
  const lo = Math.min(f / r, f - spec.binHz);
  const hi = Math.max(f * r, f + spec.binHz);
  return [lo, hi];
}

/** True if frequency g falls inside the search window around f. */
function near(spec: Spectrum, f: number, g: number): boolean {
  const [lo, hi] = binWindow(spec, f);
  return g >= lo && g <= hi;
}

/** Highest bin dB within the search window around f (floorDb if out of range). */
function peakDb(spec: Spectrum, f: number): number {
  const [lo, hi] = binWindow(spec, f);
  const k0 = Math.max(0, Math.ceil(lo / spec.binHz));
  const k1 = Math.min(spec.db.length - 1, Math.floor(hi / spec.binHz));
  let best = -Infinity;
  for (let k = k0; k <= k1; k++) best = Math.max(best, spec.db[k]);
  return best === -Infinity ? spec.floorDb : best;
}

/**
 * True if the highest bin in the search window around f is a real local
 * maximum, i.e. not a slope rising towards a stronger peak just outside the
 * window (leakage from a semitone-away partial, e.g. the 2nd harmonic of a
 * note 11 or 13 semitones below).
 */
function isLocalPeak(spec: Spectrum, f: number): boolean {
  const [lo, hi] = binWindow(spec, f);
  const k0 = Math.max(0, Math.ceil(lo / spec.binHz));
  const k1 = Math.min(spec.db.length - 1, Math.floor(hi / spec.binHz));
  let best = -Infinity;
  let kBest = -1;
  for (let k = k0; k <= k1; k++) {
    if (spec.db[k] > best) {
      best = spec.db[k];
      kBest = k;
    }
  }
  if (kBest < 0) return false;
  const left = kBest > 0 ? spec.db[kBest - 1] : -Infinity;
  const right = kBest < spec.db.length - 1 ? spec.db[kBest + 1] : -Infinity;
  return best >= left && best >= right;
}

/** True if frequency g lies on the harmonic series of fundamental f. */
function onSeries(spec: Spectrum, f: number, g: number): boolean {
  const k = Math.round(g / f);
  return k >= 1 && near(spec, k * f, g);
}

/**
 * Predicted level of harmonic h of a lower note (fundamental fl) when it lands
 * on candidate fundamental fc: mean dB of the usable harmonics h−1 and h+1;
 * if neither is usable, harmonic h−1 level − 3 dB.
 * A neighbour harmonic is usable if it is not itself on fc's harmonic series
 * and is not absent, i.e. not more than SIEVE_ABSENT_GAP_DB below the other
 * neighbour (an absent harmonic sits at leakage/floor level, which carries no
 * envelope information and would drag a dB mean arbitrarily low).
 */
function predictedHarmonicDb(spec: Spectrum, fl: number, h: number, fc: number): number {
  const cands = [h - 1, h + 1]
    .map((j) => j * fl)
    .filter((f) => !onSeries(spec, fc, f))
    .map((f) => peakDb(spec, f));
  const strongest = Math.max(...cands);
  const levels = cands.filter((db) => db >= strongest - SIEVE_ABSENT_GAP_DB);
  if (levels.length === 0) return peakDb(spec, (h - 1) * fl) - SIEVE_FALLBACK_DROP_DB;
  return levels.reduce((a, b) => a + b, 0) / levels.length;
}

/** Sieve: reject a candidate explained by a harmonic of an accepted lower note. */
function passesSieve(spec: Spectrum, midi: number, accepted: number[]): boolean {
  const fc = midiToFreq(midi);
  const own = peakDb(spec, fc);
  for (const low of accepted) {
    if (low >= midi) continue;
    const fl = midiToFreq(low);
    for (let h = SIEVE_MIN_HARMONIC; h <= SIEVE_MAX_HARMONIC; h++) {
      if (!near(spec, fc, h * fl)) continue;
      if (own < predictedHarmonicDb(spec, fl, h, fc) + SIEVE_MARGIN_DB) return false;
    }
  }
  return true;
}

/** Lowest harmonic (1..4) at or above 200 Hz, so bass neighbours are resolvable. */
function comparisonHarmonic(f0: number): number {
  for (let h = 1; h <= NEIGHBOUR_MAX_HARMONIC; h++) if (h * f0 >= NEIGHBOUR_MIN_HZ) return h;
  return NEIGHBOUR_MAX_HARMONIC;
}

/** True if frequency f lies on harmonic 1..6 of any expected note. */
function onExpectedSeries(spec: Spectrum, f: number, expected: Set<number>): boolean {
  for (const e of expected) {
    const fe = midiToFreq(e);
    for (let h = 1; h <= EXPECTED_SERIES_MAX_HARMONIC; h++) if (near(spec, f, h * fe)) return true;
  }
  return false;
}

/**
 * The candidate must beat each ±1 semitone neighbour by NEIGHBOUR_MARGIN_DB at
 * the comparison harmonic. Neighbours that are expected notes, or whose
 * comparison harmonic coincides with an expected note's harmonic series, are
 * skipped (their energy legitimately belongs to an expected note).
 * These skips apply only to expected candidates: an internal candidate (octave,
 * sub-harmonic, dominant) must beat every neighbour, otherwise an expected
 * note's own energy leaking into a semitone-away window (bass resolution is
 * ~1 bin per semitone) would accept it and fake an octave match (I1).
 */
function beatsNeighbours(spec: Spectrum, midi: number, expected: Set<number>): boolean {
  const f0 = midiToFreq(midi);
  const h = comparisonHarmonic(f0);
  const own = peakDb(spec, h * f0);
  const isExpected = expected.has(midi);
  for (const nb of [midi - 1, midi + 1]) {
    const fNb = h * midiToFreq(nb);
    if (isExpected && (expected.has(nb) || onExpectedSeries(spec, fNb, expected))) continue;
    if (own < peakDb(spec, fNb) + NEIGHBOUR_MARGIN_DB) return false;
  }
  return true;
}

/**
 * Checks whether each expected MIDI note is sounding in the spectrum.
 * Note: an empty `expected` list yields `allPresent: true` (vacuous truth);
 * callers must guard against that themselves.
 */
export function checkExpected(
  spec: Spectrum,
  expected: number[],
  extraCandidates: number[] = [],
): ExpectedResult {
  const expectedSet = new Set(expected);
  const candidates = [
    ...new Set([
      ...expected,
      ...expected.map((m) => m + 12),
      ...expected.flatMap((m) => SUBHARMONIC_OFFSETS.map((d) => m - d)),
      ...extraCandidates,
    ]),
  ].sort((a, b) => a - b);

  let maxDb = -Infinity;
  for (let k = 0; k < spec.db.length; k++) maxDb = Math.max(maxDb, spec.db[k]);
  const floorDb = Math.max(spec.floorDb, maxDb - DYNAMIC_RANGE_DB);

  const scores = new Map<number, number>();
  const accepted: number[] = [];
  for (const midi of candidates) {
    // Own-fundamental score (R4): must be ≥ MIN_SCORE_DB over the effective floor.
    const score = peakDb(spec, midiToFreq(midi)) - floorDb;
    scores.set(midi, score);
    if (
      passesSieve(spec, midi, accepted) &&
      score >= MIN_SCORE_DB &&
      score + floorDb >= maxDb - TUNING.prominenceDb &&
      isLocalPeak(spec, midiToFreq(midi)) &&
      beatsNeighbours(spec, midi, expectedSet)
    ) {
      accepted.push(midi);
    }
  }

  const acceptedSet = new Set(accepted);
  const notes = expected.map((midi): NotePresence => {
    const present = acceptedSet.has(midi);
    // An accepted note that is itself expected is explained by that expected
    // note and cannot also stand in for this one (octave dyads, I1).
    const partners = present ? [] : [midi - 12, midi + 12].filter((o) => acceptedSet.has(o) && !expectedSet.has(o));
    const level = (m: number) => (scores.get(m) ?? -Infinity) + floorDb;
    return {
      midi,
      present,
      octaveMatch: partners.length > 0,
      scoreDb: scores.get(midi) ?? -Infinity,
      levelDb: level(midi),
      // Louder of the two octave neighbours (both are always scored as candidates).
      octaveLevelDb: Math.max(level(midi - 12), level(midi + 12)),
    };
  });
  return { notes, allPresent: notes.every((n) => n.present || n.octaveMatch) };
}

import type { Hand, Hands, Song } from '../songs/types';
import { parseHand, handBeats } from '../songs/notation';

export type StepNote = { midi: number; hand: Hand; beats: number };
/**
 * `sounding`: midis of notes struck at EARLIER steps that are still held at this
 * step's beat (e.g. a long left-hand bass under a moving melody), excluding midis
 * struck again in this step. The judge treats them as expected background.
 */
export type Step = { beat: number; notes: StepNote[]; sounding: number[] };

const EPS = 1e-6;

export function buildSteps(song: Song, hands: Hands): Step[] {
  if ((hands === 'left' || hands === 'both') && !song.left) {
    throw new Error(`"${song.title}" şarkısında sol el yok.`);
  }
  const events: { beat: number; note: StepNote }[] = [];
  if (hands !== 'left') {
    for (const e of parseHand(song.right)) events.push({ beat: e.beat, note: { midi: e.midi, hand: 'right', beats: e.beats } });
  }
  if (hands !== 'right') {
    for (const e of parseHand(song.left!)) events.push({ beat: e.beat, note: { midi: e.midi, hand: 'left', beats: e.beats } });
  }
  events.sort((a, b) => a.beat - b.beat);
  const steps: Step[] = [];
  for (const ev of events) {
    const last = steps[steps.length - 1];
    if (last && Math.abs(last.beat - ev.beat) < EPS) {
      if (!last.notes.some((n) => n.midi === ev.note.midi)) last.notes.push(ev.note);
    } else {
      steps.push({ beat: ev.beat, notes: [ev.note], sounding: [] });
    }
  }
  for (const s of steps) {
    s.notes.sort((a, b) => a.midi - b.midi);
    const own = new Set(s.notes.map((n) => n.midi));
    const held = new Set<number>();
    for (const ev of events) {
      if (ev.beat >= s.beat - EPS) break; // events are sorted by beat
      if (ev.beat + ev.note.beats > s.beat + EPS && !own.has(ev.note.midi)) held.add(ev.note.midi);
    }
    s.sounding = [...held].sort((a, b) => a - b);
  }
  return steps;
}

export function songBeats(song: Song): number {
  return handBeats(song.right);
}

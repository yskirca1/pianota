import type { Hand, Hands, Song } from '../songs/types';
import { parseHand, handBeats } from '../songs/notation';

export type StepNote = { midi: number; hand: Hand; beats: number };
export type Step = { beat: number; notes: StepNote[] };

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
      steps.push({ beat: ev.beat, notes: [ev.note] });
    }
  }
  for (const s of steps) s.notes.sort((a, b) => a.midi - b.midi);
  return steps;
}

export function songBeats(song: Song): number {
  return handBeats(song.right);
}

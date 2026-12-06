import type { Hand } from '../songs/types';
import type { Step } from '../practice/steps';
import type { StepState } from '../practice/session';
import { stripStart, type KeyRect } from './keyboardLayout';

export type Bar = { midi: number; hand: Hand; x: number; w: number; y: number; h: number; state: StepState };

export const HAND_COLORS: Record<Hand, string> = { right: '#2f6fd6', left: '#e07a1f' };
const HIT_COLOR = '#2a9a55';
const MISSED_COLOR = 'rgba(120,120,120,0.35)';

/** Fixed strip start if the whole song fits in `stripW` white keys, else NaN (caller follows the active step). */
export function songWindow(keys: KeyRect[], steps: Step[], stripW = 14): number {
  const midis = new Set<number>();
  for (const s of steps) for (const n of s.notes) midis.add(n.midi);
  if (midis.size === 0) return NaN;
  const present = keys.filter((k) => midis.has(k.midi));
  if (present.length !== midis.size) return NaN;
  const x0 = stripStart(keys, midis, stripW);
  const ok = present.every((k) => k.x >= x0 - 1e-9 && k.x + k.w <= x0 + stripW + 1e-9);
  return ok ? x0 : NaN;
}

/** Bars in canvas fractions horizontally and pixels vertically; bottom edge = `beat`, top edge = `beat + viewBeats`. */
export function layoutBars(
  steps: Step[], states: StepState[], keys: KeyRect[], x0: number, stripW: number,
  beat: number, viewBeats: number, height: number,
): Bar[] {
  const byMidi = new Map(keys.map((k) => [k.midi, k]));
  const bars: Bar[] = [];
  steps.forEach((step, i) => {
    for (const note of step.notes) {
      const start = step.beat;
      const end = start + note.beats;
      if (!(end > beat && start < beat + viewBeats)) continue;
      const key = byMidi.get(note.midi);
      if (!key) continue;
      const h = (note.beats / viewBeats) * height;
      const bottom = height * (1 - (start - beat) / viewBeats);
      bars.push({
        midi: note.midi, hand: note.hand,
        x: (key.x - x0) / stripW, w: key.w / stripW,
        y: bottom - h, h, state: states[i],
      });
    }
  });
  return bars;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawBars(canvas: HTMLCanvasElement, bars: Bar[]): void {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth;
  const cssH = canvas.clientHeight;
  const pw = Math.round(cssW * dpr);
  const ph = Math.round(cssH * dpr);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  for (const b of bars) {
    const black = [1, 3, 6, 8, 10].includes(((b.midi % 12) + 12) % 12);
    const inset = black ? b.w * cssW * 0.1 : 1;
    const x = b.x * cssW + inset;
    const w = Math.max(2, b.w * cssW - inset * 2);
    ctx.fillStyle = b.state === 'hit' ? HIT_COLOR : b.state === 'missed' ? MISSED_COLOR : HAND_COLORS[b.hand];
    roundRect(ctx, x, b.y + 1, w, Math.max(2, b.h - 2), 4);
    ctx.fill();
    if (b.state === 'active') {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }
  }
}

import { describe, it, expect } from 'vitest';
import { keyboardLayout } from '../src/ui/keyboardLayout';
import { songWindow, layoutBars } from '../src/ui/noteLanes';
import { buildSteps } from '../src/practice/steps';

describe('noteLanes', () => {
  const keys = keyboardLayout(36, 96);
  const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 60, right: 'C4/1 E4/1' }, 'right');

  it('songWindow returns a fixed start when the song fits, NaN otherwise', () => {
    const x0 = songWindow(keys, steps);
    expect(Number.isNaN(x0)).toBe(false);
    const wide = buildSteps({ id: 'w', title: 'w', category: 'klasik', bpm: 60, right: 'C2/1 C6/1' }, 'right');
    expect(Number.isNaN(songWindow(keys, wide))).toBe(true);
  });

  it('layoutBars places bars by beat and key', () => {
    const x0 = songWindow(keys, steps);
    const bars = layoutBars(steps, ['active', 'pending'], keys, x0, 14, 0, 4, 400);
    expect(bars).toHaveLength(2);
    expect(bars[0].y + bars[0].h).toBeCloseTo(400);
    expect(bars[1].y + bars[1].h).toBeCloseTo(300);
    expect(bars[0].h).toBeCloseTo(100);
    expect(bars[0].x).toBeCloseTo((keys.find((k) => k.midi === 60)!.x - x0) / 14);
    expect(bars[0].state).toBe('active');
    expect(layoutBars(steps, ['hit', 'hit'], keys, x0, 14, 10, 4, 400)).toEqual([]);
  });

  it('skips notes beyond the top edge', () => {
    const x0 = songWindow(keys, steps);
    expect(layoutBars(steps, ['pending', 'pending'], keys, x0, 14, 0, 1, 400)).toHaveLength(1);
  });
});

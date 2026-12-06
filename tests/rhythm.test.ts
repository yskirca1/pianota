import { describe, it, expect } from 'vitest';
import { rhythmPressAction } from '../src/practice/rhythm';
import { buildSteps } from '../src/practice/steps';
import { PracticeSession } from '../src/practice/session';

describe('rhythmPressAction', () => {
  it('accepts a press inside the window', () => {
    expect(rhythmPressAction(1100, 1000, 1600)).toBe('accept');
  });
  it('accepts a press just before the window opens', () => {
    expect(rhythmPressAction(950, 1000, 1600)).toBe('accept');
    expect(rhythmPressAction(900, 1000, 1600)).toBe('accept');
  });
  it('asks to replay a press made well before the window', () => {
    expect(rhythmPressAction(700, 1000, 1600)).toBe('retry');
  });
  it('asks to replay a press after the window closed', () => {
    expect(rhythmPressAction(1700, 1000, 1600)).toBe('retry');
  });
});

describe('PracticeSession.stepWindow', () => {
  const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 60, right: 'C4/1 E4/1' }, 'right');

  it('gives the active step window in caller time, shifted by pauses', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 1000);
    // step 0 at beat 0 + 2 lead-in beats = 2000 ms after start
    expect(s.stepWindow()).toEqual({ openMs: 2800, closeMs: 3400 });
    s.pause(1500);
    expect(s.stepWindow()).toBeNull();
    s.resume(2000);
    expect(s.stepWindow()).toEqual({ openMs: 3300, closeMs: 3900 });
  });

  it('is null in wait mode', () => {
    expect(new PracticeSession(steps, 'wait', 60, 0).stepWindow()).toBeNull();
  });
});

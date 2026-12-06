import { describe, expect, test } from 'vitest';
import { buildSteps } from '../src/practice/steps';
import { PracticeSession } from '../src/practice/session';

const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 60, right: 'E4/1 E4/1 G4/1 C4/1' }, 'right');

describe('PracticeSession', () => {
  test('wait mode advances only on correct', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    expect(s.target()!.notes).toEqual([64]);
    expect(s.tick(500).index).toBe(0);
    expect(s.tick(500).states[0]).toBe('active');
    s.onCorrect(600);
    expect(s.tick(700).index).toBe(1);
  });

  test('wait mode passes previous step notes for re-attack', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    expect(s.target()).toEqual({ notes: [64], previous: [] });
    s.onCorrect(100);
    expect(s.target()).toEqual({ notes: [64], previous: [64] });
  });

  test('wait mode first-try scoring and stars', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    s.onCorrect(0);
    s.onWrong();
    s.onCorrect(0);
    s.onCorrect(0);
    s.onCorrect(0);
    const r = s.result();
    expect(r).toMatchObject({ total: 4, hit: 4, firstTry: 3, accuracy: 0.75, stars: 1 });
  });

  test('wait mode beat eases to the new step over 250 ms', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    s.onCorrect(1000);
    expect(s.tick(1000).beat).toBeCloseTo(0);
    expect(s.tick(1125).beat).toBeCloseTo(0.5);
    expect(s.tick(1250).beat).toBeCloseTo(1);
    expect(s.tick(5000).beat).toBeCloseTo(1);
  });

  test('rhythm mode hits inside the window', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 0);
    expect(s.tick(0).beat).toBeCloseTo(-2);
    s.onCorrect(2100);
    expect(s.tick(2100).states[0]).toBe('hit');
    expect(s.tick(2100).index).toBe(1);
  });

  test('rhythm mode marks a step missed after its window', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 0);
    const v = s.tick(2401);
    expect(v.states[0]).toBe('missed');
    expect(v.index).toBe(1);
  });

  test('rhythm mode ignores correct before the window', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 0);
    s.onCorrect(1700);
    expect(s.tick(1700).states[0]).toBe('active');
  });

  test('pause freezes the rhythm clock', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 0);
    s.pause(1000);
    const frozen = s.tick(1000).beat;
    expect(s.tick(4000).beat).toBeCloseTo(frozen);
    s.resume(6000);
    expect(s.tick(6000).beat).toBeCloseTo(frozen);
    expect(s.tick(6000).beat).toBeCloseTo(-1);
  });

  test('finished after the last step', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    for (let i = 0; i < 4; i++) s.onCorrect(i);
    const v = s.tick(10);
    expect(s.result().total).toBe(4);
    expect(v.finished).toBe(true);
    expect(v.index).toBe(4);
    expect(s.target()).toBeNull();
  });

  test('rhythm mode skips several steps in one tick and empty list finishes', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 0);
    const v = s.tick(100000);
    expect(v.finished).toBe(true);
    expect(s.result()).toMatchObject({ hit: 0, accuracy: 0, stars: 0 });
    expect(new PracticeSession([], 'wait', 60, 0).tick(0).finished).toBe(true);
  });
});

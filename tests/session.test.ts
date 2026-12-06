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

describe('wait mode: back / skip', () => {
  // steps: E4 E4 G4 C4 at beats 0,1,2,3
  test('back reopens the previous step and removes its credit', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    s.onCorrect(0); // step 0 hit (first try)
    s.onCorrect(0); // step 1 hit (first try) — say it was accepted by mistake
    expect(s.back(1000)).toBe(true);
    const v = s.tick(2000);
    expect(v.index).toBe(1);
    expect(v.states.slice(0, 3)).toEqual(['hit', 'active', 'pending']);
    expect(s.target()!.notes).toEqual([64]);
    expect(s.result().hit).toBe(1);
    s.onCorrect(2000); // replayed correctly
    expect(s.result()).toMatchObject({ hit: 2, firstTry: 2 });
  });

  test('back at the first step does nothing', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    expect(s.back(0)).toBe(false);
    expect(s.tick(0).index).toBe(0);
  });

  test('a wrong note on the step you went back from does not stick to the reopened step', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    s.onCorrect(0);
    s.onWrong(); // wrong on step 1
    s.back(0); // back to step 0
    s.onCorrect(0); // step 0 replayed cleanly
    expect(s.result().firstTry).toBe(1);
  });

  test('skip marks the step missed and moves on', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    expect(s.skip(0)).toBe(true);
    const v = s.tick(0);
    expect(v.index).toBe(1);
    expect(v.states[0]).toBe('missed');
    expect(s.result()).toMatchObject({ hit: 0, firstTry: 0 });
  });

  test('skipping the last step finishes the song; back after finishing reopens the last step', () => {
    const s = new PracticeSession(steps, 'wait', 60, 0);
    s.onCorrect(0);
    s.onCorrect(0);
    s.onCorrect(0);
    s.skip(0);
    expect(s.tick(0).finished).toBe(true);
    expect(s.back(0)).toBe(true);
    const v = s.tick(0);
    expect(v.finished).toBe(false);
    expect(v.index).toBe(3);
    expect(v.states[3]).toBe('active');
  });

  test('back and skip do nothing in rhythm mode', () => {
    const s = new PracticeSession(steps, 'rhythm', 60, 0);
    expect(s.skip(2000)).toBe(false);
    expect(s.back(2000)).toBe(false);
    expect(s.tick(2000).index).toBe(0);
  });
});

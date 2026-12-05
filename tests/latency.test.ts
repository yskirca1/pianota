import { test, expect } from 'vitest';
import { OnsetTracker } from '../src/testkit/latency';

test('onset is the first frame where level jumps ≥ 3× the quietest level', () => {
  const t = new OnsetTracker();
  t.push(0, 0.004);
  t.push(25, 0.003);
  t.push(50, 0.005);
  t.push(75, 0.02); // 0.02 ≥ 3 × 0.003 and ≥ 0.01
  t.push(100, 0.05);
  expect(t.onset).toBe(75);
});

test('quiet room noise never counts as an onset', () => {
  const t = new OnsetTracker();
  for (let i = 0; i < 10; i++) t.push(i * 25, 0.001 + (i % 2) * 0.004);
  expect(t.onset).toBeNull();
});

test('a still-ringing previous note: onset waits for a new jump', () => {
  const t = new OnsetTracker();
  t.push(0, 0.05);
  t.push(25, 0.03);
  t.push(50, 0.02);
  t.push(75, 0.07); // 0.07 ≥ 3 × 0.02
  expect(t.onset).toBe(75);
});

test('reset forgets the previous onset', () => {
  const t = new OnsetTracker();
  t.push(0, 0.002);
  t.push(25, 0.05);
  t.reset();
  expect(t.onset).toBeNull();
});

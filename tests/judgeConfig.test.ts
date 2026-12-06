import { expect, test } from 'vitest';
import { createJudge, HOP_MS } from '../src/detect/judgeConfig';

test('createJudge uses the shared settings', () => {
  const j = createJudge({ low: 36, high: 96, keyCount: 61, shift: 0 });
  j.setTarget([60], []);
  const quiet = { rms: 0.003, presence: [], dominant: null };
  for (let i = 0; i < 8; i++) j.push({ ...quiet, timeMs: i * 25 });
  const press = (t: number) =>
    j.push({ timeMs: t, rms: 0.03, presence: [], dominant: { midi: 60, cents: 0, clarity: 0.97 } }).verdict;
  expect([press(200), press(225), press(250)]).toEqual(['waiting', 'waiting', 'correct']);
  expect(HOP_MS).toBe(25);
});

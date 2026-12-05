import { describe, expect, test } from 'vitest';
import { NoteJudge, type FrameAnalysis, type JudgeResult } from '../src/detect/judge';

function frame(
  t: number,
  o: { present?: number[]; octave?: number[]; dom?: [number, number] } = {},
): FrameAnalysis {
  const presence = [
    ...(o.present ?? []).map((midi) => ({ midi, present: true, octaveMatch: false, scoreDb: 20 })),
    ...(o.octave ?? []).map((midi) => ({ midi, present: false, octaveMatch: true, scoreDb: 20 })),
  ];
  return {
    timeMs: t,
    rms: 0.1,
    presence,
    dominant: o.dom ? { midi: o.dom[0], cents: 0, clarity: o.dom[1] } : null,
  };
}

function run(j: NoteJudge, frames: FrameAnalysis[]): JudgeResult[] {
  return frames.map((f) => j.push(f));
}

describe('NoteJudge', () => {
  test('stable presence → correct', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const r = run(j, [0, 50, 100].map((t) => frame(t, { present: [60] })));
    expect(r.map((x) => x.verdict)).toEqual(['waiting', 'waiting', 'correct']);
    expect(r[2].octaveOff).toBe(false);
  });

  test('2 frames is not enough', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const r = run(j, [0, 50].map((t) => frame(t, { present: [60] })));
    expect(r.every((x) => x.verdict === 'waiting')).toBe(true);
  });

  test('dyad within 1000 ms → correct', () => {
    const j = new NoteJudge();
    j.setTarget([48, 64], []);
    const fs: FrameAnalysis[] = [];
    for (const t of [0, 50, 100]) fs.push(frame(t, { present: [48] }));
    for (const t of [500, 550, 600]) fs.push(frame(t, { present: [64] }));
    const r = run(j, fs);
    expect(r[r.length - 1].verdict).toBe('correct');
  });

  test('dyad 1500 ms apart → waiting', () => {
    const j = new NoteJudge();
    j.setTarget([48, 64], []);
    const fs: FrameAnalysis[] = [];
    for (const t of [0, 50, 100]) fs.push(frame(t, { present: [48] }));
    for (const t of [1500, 1550, 1600]) fs.push(frame(t, { present: [64] }));
    const r = run(j, fs);
    expect(r.every((x) => x.verdict === 'waiting')).toBe(true);
  });

  test('octave match → correct with octaveOff', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const r = run(j, [0, 50, 100].map((t) => frame(t, { octave: [60] })));
    expect(r[2]).toEqual({ verdict: 'correct', octaveOff: true });
  });

  test('repeated note requires re-attack', () => {
    const j = new NoteJudge();
    j.setTarget([60], [60]);
    let t = 0;
    const next = (o: Parameters<typeof frame>[1]) => j.push(frame((t += 50), o));
    for (let i = 0; i < 10; i++) expect(next({ present: [60] }).verdict).toBe('waiting');
    expect(next({}).verdict).toBe('waiting');
    expect(next({}).verdict).toBe('waiting');
    expect(next({ present: [60] }).verdict).toBe('waiting');
    expect(next({ present: [60] }).verdict).toBe('waiting');
    expect(next({ present: [60] }).verdict).toBe('correct');
  });

  test('wrong after 6 stable clear frames', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const r = run(j, Array.from({ length: 6 }, (_, i) => frame(i * 50, { dom: [62, 0.95] })));
    expect(r.map((x) => x.verdict)).toEqual([
      'waiting', 'waiting', 'waiting', 'waiting', 'waiting', 'wrong',
    ]);
    // same pitch continuing does not re-fire
    const more = run(j, Array.from({ length: 10 }, (_, i) => frame(300 + i * 50, { dom: [62, 0.95] })));
    expect(more.every((x) => x.verdict === 'waiting')).toBe(true);
    // interrupted then same pitch again fires anew
    j.push(frame(800, {}));
    const again = run(j, Array.from({ length: 6 }, (_, i) => frame(850 + i * 50, { dom: [62, 0.95] })));
    expect(again[5].verdict).toBe('wrong');
  });

  test('brief glitch is not wrong', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const fs = [0, 50, 100].map((t) => frame(t, { dom: [62, 0.95] }));
    fs.push(frame(150, {}));
    for (let i = 0; i < 3; i++) fs.push(frame(200 + i * 50, { dom: [62, 0.95] }));
    expect(run(j, fs).every((x) => x.verdict === 'waiting')).toBe(true);
  });

  test('previous note tail is never wrong', () => {
    const j = new NoteJudge();
    j.setTarget([64], [60]);
    const r = run(j, Array.from({ length: 20 }, (_, i) => frame(i * 50, { dom: [60, 0.98] })));
    expect(r.some((x) => x.verdict === 'wrong')).toBe(false);
  });

  test('octave of target is never wrong', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const r = run(j, Array.from({ length: 10 }, (_, i) => frame(i * 50, { dom: [72, 0.95] })));
    expect(r.some((x) => x.verdict === 'wrong')).toBe(false);
  });

  test('noise never wrong', () => {
    const j = new NoteJudge();
    j.setTarget([60], [55]);
    let seed = 12345;
    let last = -1;
    const fs: FrameAnalysis[] = [];
    for (let i = 0; i < 200; i++) {
      let m: number;
      do {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        m = 40 + (seed % 40);
      } while (m === last);
      last = m;
      fs.push(frame(i * 50, { dom: [m, 0.95] }));
    }
    expect(run(j, fs).some((x) => x.verdict === 'wrong')).toBe(false);
  });

  test('sliding pitch never wrong', () => {
    const j = new NoteJudge();
    j.setTarget([60], []);
    const fs: FrameAnalysis[] = [];
    for (let m = 55; m <= 70; m++) fs.push(frame((m - 55) * 50, { dom: [m, 0.95] }));
    expect(run(j, fs).some((x) => x.verdict === 'wrong')).toBe(false);
  });

  const wrongs = (j: NoteJudge, midi: number) =>
    run(j, Array.from({ length: 8 }, (_, i) => frame(i * 50, { dom: [midi, 0.97] }))).some(
      (x) => x.verdict === 'wrong',
    );

  test('dominant outside the heard range is never wrong', () => {
    const j = new NoteJudge({ heardRange: { low: 36, high: 96 } });
    j.setTarget([48, 63], []);
    expect(wrongs(j, 29)).toBe(false);
    j.setTarget([60], []);
    expect(wrongs(j, 100)).toBe(false);
    j.setTarget([60], []);
    expect(wrongs(j, 62)).toBe(true); // in range, unrelated → still wrong
    // without a range the out-of-range pitch is judged as before
    const k = new NoteJudge();
    k.setTarget([60], []);
    expect(wrongs(k, 100)).toBe(true);
  });

  test('sub-harmonic of a target or previous note is never wrong', () => {
    for (const off of [12, 19, 24, 28, 31, 34, 36]) {
      const j = new NoteJudge();
      j.setTarget([51, 72], []);
      expect(wrongs(j, 72 - off), `target-${off}`).toBe(false);
      j.setTarget([84], [67]);
      expect(wrongs(j, 67 - off), `previous-${off}`).toBe(false);
    }
    const j = new NoteJudge();
    j.setTarget([51, 60], []);
    expect(wrongs(j, 32)).toBe(false); // 51 − 19 (pitchy case 51+60 → 32)
    j.setTarget([51, 60], []);
    expect(wrongs(j, 30)).toBe(true); // not a sub-harmonic → wrong
  });
});

describe('onset requirement (onsetRiseDb)', () => {
  const pf = (t: number, midi: number, scoreDb: number, present = true, octaveMatch = false, rms = 0.01) => ({
    timeMs: t,
    rms,
    presence: [{ midi, present, octaveMatch, scoreDb }],
    dominant: null,
  });

  test('a steady sound sitting on the target never counts', () => {
    const j = new NoteJudge({ onsetRiseDb: 12 });
    j.setTarget([60], []);
    for (let i = 0; i < 40; i++) expect(j.push(pf(i * 25, 60, 30)).verdict).toBe('waiting');
  });

  test('the target rising 12 dB above its quiet level counts', () => {
    const j = new NoteJudge({ onsetRiseDb: 12 });
    j.setTarget([60], []);
    for (let i = 0; i < 4; i++) j.push(pf(i * 25, 60, 18));
    expect(j.push(pf(100, 60, 35)).verdict).toBe('waiting');
    expect(j.push(pf(125, 60, 35)).verdict).toBe('waiting');
    expect(j.push(pf(150, 60, 35)).verdict).toBe('correct');
  });

  test('a rise smaller than 12 dB does not count', () => {
    const j = new NoteJudge({ onsetRiseDb: 12 });
    j.setTarget([60], []);
    for (let i = 0; i < 4; i++) j.push(pf(i * 25, 60, 20));
    for (let i = 4; i < 20; i++) expect(j.push(pf(i * 25, 60, 30)).verdict).toBe('waiting');
  });

  test('an octave match counts only after the input level jumps', () => {
    const steady = new NoteJudge({ onsetRiseDb: 12 });
    steady.setTarget([60], []);
    for (let i = 0; i < 20; i++) expect(steady.push(pf(i * 25, 60, 0, false, true, 0.01)).verdict).toBe('waiting');

    const j = new NoteJudge({ onsetRiseDb: 12 });
    j.setTarget([60], []);
    j.push(pf(0, 60, 0, false, false, 0.003));
    let v = 'waiting';
    for (let i = 1; i <= 3; i++) v = j.push(pf(i * 25, 60, 0, false, true, 0.03)).verdict;
    expect(v).toBe('correct');
  });
});

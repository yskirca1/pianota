import { describe, expect, test } from 'vitest';
import { NoteJudge, type FrameAnalysis, type JudgeResult } from '../src/detect/judge';

function frame(
  t: number,
  o: { present?: number[]; octave?: number[]; dom?: [number, number] } = {},
): FrameAnalysis {
  const presence = [
    ...(o.present ?? []).map((midi) => ({ midi, present: true, octaveMatch: false, scoreDb: 20, levelDb: -40, octaveLevelDb: -Infinity })),
    ...(o.octave ?? []).map((midi) => ({ midi, present: false, octaveMatch: true, scoreDb: 20, levelDb: -Infinity, octaveLevelDb: -40 })),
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

describe("a press must be real (onsetRiseDb + levelRiseDb)", () => {
  // levelDb: absolute level at the note; octaveLevelDb: louder octave neighbour; rms: overall input.
  const pf = (t: number, levelDb: number, rms: number, present = true, octaveLevelDb = -80) => ({
    timeMs: t,
    rms,
    presence: [{ midi: 60, present, octaveMatch: !present, scoreDb: 20, levelDb, octaveLevelDb }],
    dominant: null,
  });
  const judge = (o = { onsetRiseDb: 12, levelRiseDb: 4 }) => {
    const j = new NoteJudge(o);
    j.setTarget([60], []);
    return j;
  };

  test("noise sitting on the target with a steady overall level never counts", () => {
    const j = judge();
    const levels = [-50, -75, -48, -30, -70, -45, -49, -73, -28, -51, -46, -74];
    for (let i = 0; i < 120; i++) expect(j.push(pf(i * 25, levels[i % 12], 0.003 + (i % 3) * 0.0003)).verdict).toBe("waiting");
  });

  test("the previous note fading out (level falling) never counts", () => {
    const j = judge();
    for (let i = 0; i < 60; i++) expect(j.push(pf(i * 25, -30 + (i % 2) * 20, 0.05 * Math.exp(-i / 10))).verdict).toBe("waiting");
  });

  test("a press: overall level jumps and the note rises 12 dB -> correct", () => {
    const j = judge();
    for (let i = 0; i < 8; i++) j.push(pf(i * 25, -55, 0.003));
    expect(j.push(pf(200, -20, 0.02)).verdict).toBe("waiting");
    expect(j.push(pf(225, -18, 0.03)).verdict).toBe("waiting");
    expect(j.push(pf(250, -18, 0.03)).verdict).toBe("correct");
  });

  test("a level jump alone (someone talks) does not count without the note rising", () => {
    const j = judge();
    for (let i = 0; i < 8; i++) j.push(pf(i * 25, -40, 0.003));
    for (let i = 8; i < 40; i++) expect(j.push(pf(i * 25, -35, 0.03)).verdict).toBe("waiting");
  });

  test("an octave press counts when the octave note rises with the level jump", () => {
    const j = judge();
    for (let i = 0; i < 8; i++) j.push(pf(i * 25, -60, 0.003, false, -60));
    let v = "waiting";
    for (let i = 8; i < 11; i++) v = j.push(pf(i * 25, -60, 0.03, false, -18)).verdict;
    expect(v).toBe("correct");
  });

  test("with both options off the judge behaves as before (presence only)", () => {
    const j = judge({ onsetRiseDb: 0, levelRiseDb: 0 });
    let v = "waiting";
    for (let i = 0; i < 3; i++) v = j.push(pf(i * 25, -50, 0.003)).verdict;
    expect(v).toBe("correct");
  });
});

describe('pitchDecides: the pitch detector decides single notes', () => {
  const f = (t: number, rms: number, dom: [number, number] | null, present: number[] = []) => ({
    timeMs: t,
    rms,
    presence: present.map((midi) => ({ midi, present: true, octaveMatch: false, scoreDb: 30, levelDb: -20, octaveLevelDb: -80 })),
    dominant: dom ? { midi: dom[0], cents: 0, clarity: dom[1] } : null,
  });
  const judge = (target: number[]) => {
    const j = new NoteJudge({ pitchDecides: true, levelRiseDb: 4, onsetRiseDb: 12, presentFrames: 3 });
    j.setTarget(target, []);
    // Quiet room before the press: the targets are analysed but low and not present.
    for (let i = 0; i < 8; i++)
      j.push({
        ...f(i * 25, 0.003, null),
        presence: target.map((midi) => ({ midi, present: false, octaveMatch: false, scoreDb: 0, levelDb: -70, octaveLevelDb: -80 })),
      });
    return j;
  };

  test('the right key pressed: pitch = target for 3 frames -> correct', () => {
    const j = judge([60]);
    const v = [0, 1, 2].map((i) => j.push(f(200 + i * 25, 0.03, [60, 0.97])).verdict);
    expect(v).toEqual(['waiting', 'waiting', 'correct']);
  });

  test('a wrong key: the spectrum may claim the target, the pitch says otherwise -> never correct', () => {
    const j = judge([60]);
    for (let i = 0; i < 40; i++) expect(j.push(f(200 + i * 25, 0.03, [67, 0.97], [60])).verdict).not.toBe('correct');
  });

  test('no clear pitch (noise) never counts, even if the spectrum claims the target', () => {
    const j = judge([60]);
    for (let i = 0; i < 40; i++) expect(j.push(f(200 + i * 25, 0.03, [60, 0.5], [60])).verdict).toBe('waiting');
  });

  test('the target an octave up counts, marked octaveOff', () => {
    const j = judge([60]);
    let r = { verdict: 'waiting', octaveOff: false } as JudgeResult;
    for (let i = 0; i < 3; i++) r = j.push(f(200 + i * 25, 0.03, [72, 0.97]));
    expect(r).toEqual({ verdict: 'correct', octaveOff: true });
  });

  test('a steady pitch without a press (no level jump) does not count', () => {
    const j = new NoteJudge({ pitchDecides: true, levelRiseDb: 4, presentFrames: 3 });
    j.setTarget([60], []);
    for (let i = 0; i < 40; i++) expect(j.push(f(i * 25, 0.03, [60, 0.97])).verdict).toBe('waiting');
  });

  test('two hands: a clear unrelated pitch blocks the spectral match', () => {
    const j = judge([48, 64]);
    for (let i = 0; i < 40; i++) expect(j.push(f(200 + i * 25, 0.03, [55, 0.97], [48, 64])).verdict).not.toBe('correct');
  });

  test('two hands: dominant on one of the notes -> spectral match counts', () => {
    const j = judge([48, 64]);
    const v = [0, 1, 2].map((i) => j.push(f(200 + i * 25, 0.03, [48, 0.97], [48, 64])).verdict);
    expect(v[2]).toBe('correct');
  });
});

describe('sounding: notes held from earlier steps (long bass under the melody)', () => {
  const f = (t: number, rms: number, dom: [number, number] | null, present: number[] = [], level = -20) => ({
    timeMs: t,
    rms,
    presence: present.map((midi) => ({ midi, present: true, octaveMatch: false, scoreDb: 30, levelDb: level, octaveLevelDb: -80 })),
    dominant: dom ? { midi: dom[0], cents: 0, clarity: dom[1] } : null,
  });
  const quiet = (j: NoteJudge, target: number[]) => {
    for (let i = 0; i < 8; i++)
      j.push({
        ...f(i * 25, 0.003, null),
        presence: target.map((midi) => ({ midi, present: false, octaveMatch: false, scoreDb: 0, levelDb: -70, octaveLevelDb: -80 })),
      });
  };
  const make = () => new NoteJudge({ pitchDecides: true, levelRiseDb: 4, onsetRiseDb: 12, presentFrames: 3, wrongFrames: 12 });

  test.each([45, 33, 57])('a clear stable dominant %i (held A2, its octave or sub-harmonic) is never wrong', (dom) => {
    const j = make();
    j.setTarget([60], [62], [45]);
    for (let i = 0; i < 80; i++) expect(j.push(f(i * 25, 0.03, [dom, 0.97])).verdict).not.toBe('wrong');
  });

  test('without sounding the same held note would be called wrong (control)', () => {
    const j = make();
    j.setTarget([60], [62]);
    const v = Array.from({ length: 20 }, (_, i) => j.push(f(i * 25, 0.03, [45, 0.97])).verdict);
    expect(v).toContain('wrong');
  });

  test('a single target with sounding uses the spectral path: counts even if the held bass dominates', () => {
    const j = make();
    j.setTarget([60], [], [45]);
    quiet(j, [60]);
    const v = [0, 1, 2].map((i) => j.push(f(200 + i * 25, 0.03, [45, 0.97], [60])).verdict);
    expect(v).toEqual(['waiting', 'waiting', 'correct']);
  });

  test('with sounding, a clear pitch unrelated to target and held notes still vetoes', () => {
    const j = make();
    j.setTarget([60], [], [45]);
    quiet(j, [60]);
    for (let i = 0; i < 40; i++) expect(j.push(f(200 + i * 25, 0.03, [67, 0.97], [60])).verdict).not.toBe('correct');
  });

  test('with sounding, a real wrong key (unrelated clear pitch) is still wrong', () => {
    const j = make();
    j.setTarget([60], [], [45]);
    const v = Array.from({ length: 20 }, (_, i) => j.push(f(i * 25, 0.03, [62, 0.97])).verdict);
    expect(v).toContain('wrong');
  });
});

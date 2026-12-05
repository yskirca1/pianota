import type { MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import type { KeyboardRange } from '../calibrate/range';
import { OnsetTracker } from '../testkit/latency';
import { NoteJudge, type FrameAnalysis } from '../detect/judge';
import { buildTestSequence, type TestItem } from '../testkit/sequence';
import type { ItemResult } from '../testkit/metrics';
import { renderKeyboard } from './keyboard';
import { h, show, orgPanel } from './dom';

type Mark = 'target' | 'correct' | 'wrong';

const ITEM_TIMEOUT_MS = 15000;
const ADVANCE_MS = 600;
/** Analysis cadence: 40 frames/s halves press → green latency vs 50 ms. */
const HOP_MS = 25;
const WRONG_SHOW_MS = 1500;
/** Dead input (RMS exactly 0 or AudioContext not running) for this long pauses the test. */
const DEAD_INPUT_MS = 1000;

export type TestDiagnostics = { avgRms: number; avgLatencyMs: number | null; avgFrameMs: number };

/** Runs the 30-item test; calls `onDone` with one result per item and diagnostics. */
export function runTest(
  root: HTMLElement,
  mic: MicHandle,
  range: KeyboardRange,
  seed: number,
  onDone: (results: ItemResult[], diag: TestDiagnostics) => void,
): void {
  const items: TestItem[] = buildTestSequence(range, seed);
  const shift = range.shift;
  // Frame counts keep the original durations at the faster 25 ms cadence:
  // 3 frames = 75 ms stable to accept, 4 = 100 ms release, 12 = 300 ms stable to say "wrong".
  const judge = new NoteJudge({
    heardRange: { low: range.low + shift, high: range.high + shift },
    presentFrames: 3,
    absentFrames: 4,
    wrongFrames: 12,
    // A press must be real: the overall level jumps ≥ 4 dB over its recent maximum
    // and the note rises ≥ 12 dB over its own quiet level. Room noise, hum and the
    // previous note fading out never do both.
    onsetRiseDb: 12,
    levelRiseDb: 4,
    // Single notes: the pitch detector decides (a wrong key reads as that key).
    pitchDecides: true,
  });
  const onsets = new OnsetTracker();
  const latencies: number[] = [];
  let computeSum = 0;
  // Clear pitches heard during the current item (real keys) -> diagnostic in the summary.
  const heardCounts = new Map<number, number>();
  const mostHeard = (): number | null => {
    let best: number | null = null;
    for (const [m, n] of heardCounts) if (best === null || n > heardCounts.get(best)!) best = m;
    return best;
  };
  const results: ItemResult[] = [];

  const progress = h('span');
  const heading = h('p', { class: 'line' });
  const kb = h('div', { class: 'keys' });
  const status = h('p', { class: 'status' });
  const undo = h('button', { class: 'secondary', text: 'Gerçekten yanlış bastım' });
  const skip = h('button', { class: 'secondary', text: 'Bastım ama duymadı' });
  const resume = h('button', { class: 'primary', text: 'Devam' });
  undo.hidden = true;
  resume.hidden = true;
  show(
    root,
    orgPanel([h('p', { class: 'row' }, [h('span', { text: 'Pianota' }), progress]), heading, status], [kb]),
    undo,
    skip,
    resume,
  );

  let index = 0;
  let phase: 'running' | 'advancing' | 'paused' | 'done' = 'running';
  let itemStart = 0;
  let falseWrongs = 0;
  let countedIndex = -1; // item whose falseWrongs are being counted
  let deadSince: number | null = null;
  let rmsSum = 0;
  let rmsFrames = 0;
  let heardNotes: number[] = [];
  let stopLoop: (() => void) | null = null;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let advance: ReturnType<typeof setTimeout> | undefined;
  let wrongHide: ReturnType<typeof setTimeout> | undefined;

  const item = () => items[index];
  const marks = (m: Mark, extra?: [number, Mark]) => {
    const map = new Map<number, Mark>(item().notes.map((n) => [n, m]));
    if (extra && !map.has(extra[0])) map.set(extra[0], extra[1]);
    return map;
  };
  const clearTimers = () => {
    clearTimeout(timeout);
    clearTimeout(advance);
    clearTimeout(wrongHide);
  };

  function startItem(): void {
    if (index >= items.length) return finishAll();
    const it = item();
    const prev = index > 0 ? items[index - 1].notes : [];
    const target = it.notes.map((n) => n + shift);
    const previous = prev.map((n) => n + shift);
    // Only the target notes go to detection: sending the (likely still ringing)
    // previous notes would switch off the neighbour/leakage protection for them.
    // The judge uses `previous` itself for re-attack and the wrong filter.
    heardNotes = target;
    judge.setTarget(target, previous);
    // Restarting the same item after a pause keeps its "wrong" count (M1).
    if (index !== countedIndex) {
      falseWrongs = 0;
      countedIndex = index;
    }
    deadSince = null;
    onsets.reset();
    heardCounts.clear();
    itemStart = performance.now();
    phase = 'running';
    progress.textContent = `${index + 1} / ${items.length}`;
    heading.textContent =
      it.kind === 'single' ? 'Tek el: işaretli tuşa bas' : 'İki el: iki işaretli tuşa birlikte bas';
    status.textContent = '';
    status.className = 'status';
    undo.hidden = true;
    skip.hidden = false;
    resume.hidden = true;
    renderKeyboard(kb, range, marks('target'));
    clearTimers();
    timeout = setTimeout(() => finishItem(false, false), ITEM_TIMEOUT_MS);
    if (!stopLoop) stopLoop = startLoop(mic.analyser, () => heardNotes, onFrame, HOP_MS);
  }

  function finishItem(detected: boolean, octaveOff: boolean): void {
    if (phase !== 'running') return;
    clearTimers();
    results.push({
      kind: item().kind,
      detected,
      falseWrongs,
      octaveOff,
      ms: Math.round(performance.now() - itemStart),
      target: item().notes,
      heard: mostHeard(),
    });
    if (detected) {
      renderKeyboard(kb, range, marks('correct'));
      status.textContent = 'Doğru!';
      status.className = 'status ok';
    }
    undo.hidden = true;
    index++;
    phase = 'advancing';
    advance = setTimeout(startItem, detected ? ADVANCE_MS : 0);
  }

  function onFrame(f: FrameAnalysis, computeMs: number): void {
    if (phase !== 'running') return;
    if (f.rms === 0 || mic.ctx.state !== 'running') {
      deadSince ??= f.timeMs;
      if (f.timeMs - deadSince > DEAD_INPUT_MS) {
        void mic.ctx.resume();
        pause('Mikrofon sesi gelmiyor. Mikrofonu kapatan bir şey olmadığından emin ol, sonra Devam’a dokun.');
      }
      return;
    }
    deadSince = null;
    rmsSum += f.rms;
    rmsFrames++;
    if (f.dominant && f.dominant.clarity >= 0.9) {
      const real = f.dominant.midi - shift;
      heardCounts.set(real, (heardCounts.get(real) ?? 0) + 1);
    }
    computeSum += computeMs;
    onsets.push(f.timeMs, f.rms);
    const r = judge.push(f);
    if (r.verdict === 'correct') {
      if (onsets.onset !== null) latencies.push(f.timeMs - onsets.onset);
      return finishItem(true, r.octaveOff);
    }
    if (r.verdict !== 'wrong') return;
    falseWrongs++;
    status.textContent = 'Yanlış';
    status.className = 'status error';
    undo.hidden = false;
    const real = f.dominant ? f.dominant.midi - shift : NaN;
    const extra: [number, Mark] | undefined =
      real >= range.low && real <= range.high ? [real, 'wrong'] : undefined;
    renderKeyboard(kb, range, marks('target', extra));
    clearTimeout(wrongHide);
    wrongHide = setTimeout(() => {
      if (phase !== 'running') return;
      status.textContent = '';
      status.className = 'status';
      renderKeyboard(kb, range, marks('target'));
    }, WRONG_SHOW_MS);
  }

  function finishAll(): void {
    phase = 'done';
    clearTimers();
    stopLoop?.();
    stopLoop = null;
    document.removeEventListener('visibilitychange', onVisibility);
    onDone(results, {
      avgRms: rmsFrames ? rmsSum / rmsFrames : 0,
      avgLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
      avgFrameMs: rmsFrames ? Math.round((computeSum / rmsFrames) * 10) / 10 : 0,
    });
  }

  function pause(message: string): void {
    if (phase === 'done' || phase === 'paused') return;
    clearTimers();
    stopLoop?.();
    stopLoop = null;
    phase = 'paused';
    status.textContent = message;
    status.className = 'status';
    undo.hidden = true;
    skip.hidden = true;
    resume.hidden = false;
  }

  function onVisibility(): void {
    if (document.visibilityState === 'hidden') pause('Test durdu. Hazır olunca Devam’a dokun.');
  }

  undo.addEventListener('click', () => {
    falseWrongs = Math.max(0, falseWrongs - 1);
    undo.hidden = true;
    status.textContent = '';
    status.className = 'status';
  });
  skip.addEventListener('click', () => finishItem(false, false));
  resume.addEventListener('click', () => {
    void mic.ctx.resume(); // iOS may suspend the AudioContext while in background
    startItem(); // the interrupted item restarts with a fresh 15 s window, keeping its wrong count
  });
  document.addEventListener('visibilitychange', onVisibility);

  startItem();
}

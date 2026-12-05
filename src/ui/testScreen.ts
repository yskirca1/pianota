import type { MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import type { KeyboardRange } from '../calibrate/range';
import { NoteJudge, type FrameAnalysis } from '../detect/judge';
import { buildTestSequence, type TestItem } from '../testkit/sequence';
import type { ItemResult } from '../testkit/metrics';
import { renderKeyboard } from './keyboard';
import { h, show } from './dom';

type Mark = 'target' | 'correct' | 'wrong';

const ITEM_TIMEOUT_MS = 15000;
const ADVANCE_MS = 600;
const WRONG_SHOW_MS = 1500;

/** Runs the 30-item test; calls `onDone` with one result per item. */
export function runTest(
  root: HTMLElement,
  mic: MicHandle,
  range: KeyboardRange,
  seed: number,
  onDone: (results: ItemResult[]) => void,
): void {
  const items: TestItem[] = buildTestSequence(range, seed);
  const shift = range.shift;
  const judge = new NoteJudge({ heardRange: { low: range.low + shift, high: range.high + shift } });
  const results: ItemResult[] = [];

  const progress = h('p', { class: 'muted' });
  const heading = h('p', { class: 'prompt' });
  const kb = h('div', { class: 'keyboard' });
  const status = h('p', { class: 'status' });
  const undo = h('button', { class: 'secondary', text: 'Gerçekten yanlış bastım' });
  const skip = h('button', { class: 'secondary', text: 'Bastım ama duymadı' });
  const resume = h('button', { class: 'primary', text: 'Devam' });
  undo.hidden = true;
  resume.hidden = true;
  show(root, progress, heading, kb, status, undo, skip, resume);

  let index = 0;
  let phase: 'running' | 'advancing' | 'paused' | 'done' = 'running';
  let itemStart = 0;
  let falseWrongs = 0;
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
    falseWrongs = 0;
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
    if (!stopLoop) stopLoop = startLoop(mic.analyser, () => heardNotes, onFrame);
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

  function onFrame(f: FrameAnalysis): void {
    if (phase !== 'running') return;
    const r = judge.push(f);
    if (r.verdict === 'correct') return finishItem(true, r.octaveOff);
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
    onDone(results);
  }

  function onVisibility(): void {
    if (document.visibilityState !== 'hidden' || phase === 'done' || phase === 'paused') return;
    clearTimers();
    stopLoop?.();
    stopLoop = null;
    phase = 'paused';
    status.textContent = 'Test durdu. Hazır olunca Devam’a dokun.';
    status.className = 'status';
    undo.hidden = true;
    skip.hidden = true;
    resume.hidden = false;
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
    startItem(); // the interrupted item restarts with a fresh 15 s window
  });
  document.addEventListener('visibilitychange', onVisibility);

  startItem();
}

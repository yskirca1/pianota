import type { MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import type { Calibration } from '../app/calibrationStore';
import { manualRange, rangeFromCalibration } from '../calibrate/range';
import { StableNote, ReleaseWait } from '../calibrate/stable';
import { noteLabelTr } from '../core/notes';
import { h, show, orgPanel } from './dom';

type Done = (c: Calibration) => void;

/** Failed calibrations before the manual keyboard-size choice is offered. */
const MANUAL_AFTER_FAILURES = 2;

/** Keyboard calibration flow (leftmost/rightmost key, retry, manual size); calls `onDone` at the end. */
export function runCalibration(root: HTMLElement, mic: MicHandle, onDone: Done): void {
  showCalibrate(root, mic, onDone);
}

function showCalibrate(root: HTMLElement, mic: MicHandle, onDone: Done, failures = 0): void {
  void mic.ctx.resume(); // may be suspended (created outside the gesture, or after background)
  const prompt = h('p', { class: 'prompt' });
  const heard = h('p', { class: 'big', text: '–' });
  const info = h('p', { class: 'small' });
  const setPrompt = (side: 'soldaki' | 'sağdaki') =>
    (prompt.innerHTML = `Orgun <strong>en ${side}</strong> tuşuna bas ve bırak.`);
  setPrompt('soldaki');
  const manual =
    failures >= MANUAL_AFTER_FAILURES
      ? h('button', {
          class: 'secondary',
          text: 'Klavyeyi elle seç',
          onclick: () => {
            cleanup();
            showManualChoice(root, mic, onDone, failures);
          },
        })
      : null;
  show(
    root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    prompt,
    orgPanel([h('p', { class: 'small', text: 'Duyulan nota' }), heard, info]),
    ...(manual ? [manual] : []),
  );

  const stable = new StableNote(6, 0.9);
  const release = new ReleaseWait(3, 0.9);
  let phase: 'low' | 'release' | 'high' = 'low';
  let low = 0;

  const onVisibility = () => {
    if (document.visibilityState === 'visible') void mic.ctx.resume();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const stop = startLoop(mic.analyser, () => [], (f) => {
    const d = f.dominant;
    heard.textContent = d && d.clarity >= 0.9 ? noteLabelTr(d.midi) : '–';
    if (phase === 'release') {
      // Released once the accepted pitch is gone (not only on full silence,
      // which room noise can prevent).
      if (release.push(d)) {
        phase = 'high';
        stable.reset();
        info.textContent = '';
        setPrompt('sağdaki');
      }
      return;
    }
    const midi = stable.push(d);
    if (midi === null) return;
    if (phase === 'low') {
      low = midi;
      phase = 'release';
      release.reset(midi);
      info.textContent = `Sol tuş kaydedildi (${noteLabelTr(midi)}). Tuşu bırak.`;
      return;
    }
    cleanup();
    finishCalibration(root, mic, onDone, low, midi, failures);
  });

  function cleanup(): void {
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
  }
}

function finishCalibration(
  root: HTMLElement,
  mic: MicHandle,
  onDone: Done,
  heardLow: number,
  heardHigh: number,
  failures: number,
): void {
  const r = rangeFromCalibration(heardLow, heardHigh);
  const heardText = `Duyulan en sol: ${noteLabelTr(heardLow)}, en sağ: ${noteLabelTr(heardHigh)}`;
  if ('error' in r) {
    const failed = failures + 1;
    show(
      root,
      h('h1', { text: 'Klavyeyi tanıyalım' }),
      orgPanel([
        h('p', { class: 'line', text: 'Tuşlar tam algılanamadı.' }),
        h('p', { class: 'small', text: heardText }),
      ]),
      h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic, onDone, failed) }),
      ...(failed >= MANUAL_AFTER_FAILURES ? manualChoiceNodes(root, onDone) : []),
    );
    return;
  }
  const calib: Calibration = { range: r, heardLow, heardHigh, manual: false };
  show(
    root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    orgPanel([
      h('p', { class: 'line', text: `${r.keyCount} tuşlu org bulundu` }),
      h('p', { class: 'small', text: heardText }),
    ]),
    h('button', { class: 'primary', text: 'Devam', onclick: () => onDone(calib) }),
    h('button', { class: 'secondary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic, onDone, failures) }),
  );
}

/** Buttons for choosing the keyboard size by hand (no octave shift). */
function manualChoiceNodes(root: HTMLElement, onDone: Done): Node[] {
  const sizes = [49, 61, 76, 88] as const;
  return [
    h('p', { class: 'prompt', text: 'Ya da orgun kaç tuşlu olduğunu seç:' }),
    ...sizes.map((n) =>
      h('button', {
        class: 'secondary',
        text: `${n} tuş`,
        onclick: () => onDone({ range: manualRange(n), heardLow: null, heardHigh: null, manual: true }),
      }),
    ),
  ];
}

function showManualChoice(root: HTMLElement, mic: MicHandle, onDone: Done, failures: number): void {
  show(
    root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic, onDone, failures) }),
    ...manualChoiceNodes(root, onDone),
  );
}

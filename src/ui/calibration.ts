import type { MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import type { Calibration } from '../app/calibrationStore';
import { manualRange, rangeFromCalibration } from '../calibrate/range';
import { StableNote, ReleaseWait } from '../calibrate/stable';
import { offerManual, MANUAL_AFTER_MS } from '../calibrate/manualOffer';
import { noteLabelTr } from '../core/notes';
import { h, show, orgPanel } from './dom';

type Done = (c: Calibration) => void;
type Flow = { root: HTMLElement; mic: MicHandle; onDone: Done; onCancel?: () => void };

/**
 * Keyboard calibration flow (leftmost/rightmost key, retry, manual size); calls `onDone`
 * at the end, or `onCancel` when the user taps Vazgeç (shown on every screen if given).
 */
export function runCalibration(root: HTMLElement, mic: MicHandle, onDone: Done, onCancel?: () => void): void {
  showCalibrate({ root, mic, onDone, onCancel });
}

/** The Vazgeç button; `before` runs first (e.g. stopping the mic loop). */
function cancelNodes(f: Flow, before?: () => void): Node[] {
  if (!f.onCancel) return [];
  const cancel = f.onCancel;
  return [
    h('button', {
      class: 'secondary',
      text: 'Vazgeç',
      onclick: () => {
        before?.();
        cancel();
      },
    }),
  ];
}

function showCalibrate(f: Flow, failures = 0): void {
  const { root, mic } = f;
  void mic.ctx.resume(); // may be suspended (created outside the gesture, or after background)
  const prompt = h('p', { class: 'prompt' });
  const heard = h('p', { class: 'big', text: '–' });
  const info = h('p', { class: 'small' });
  const setPrompt = (side: 'soldaki' | 'sağdaki') =>
    (prompt.innerHTML = `Orgun <strong>en ${side}</strong> tuşuna bas ve bırak.`);
  setPrompt('soldaki');
  const manual = h('button', {
    class: 'secondary',
    text: 'Klavyeyi elle seç',
    onclick: () => {
      cleanup();
      showManualChoice(f, failures);
    },
  });
  // Offered after two failed attempts, or after 20 s on this attempt without a result.
  manual.hidden = !offerManual(failures, 0);
  const manualTimer = manual.hidden ? setTimeout(() => (manual.hidden = false), MANUAL_AFTER_MS) : undefined;
  show(
    root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    prompt,
    orgPanel([h('p', { class: 'small', text: 'Duyulan nota' }), heard, info]),
    manual,
    ...cancelNodes(f, () => cleanup()),
  );

  const stable = new StableNote(6, 0.9);
  const release = new ReleaseWait(3, 0.9);
  let phase: 'low' | 'release' | 'high' = 'low';
  let low = 0;

  const onVisibility = () => {
    if (document.visibilityState === 'visible') void mic.ctx.resume();
  };
  document.addEventListener('visibilitychange', onVisibility);

  const stop = startLoop(mic.analyser, () => [], (fr) => {
    const d = fr.dominant;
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
    finishCalibration(f, low, midi, failures);
  });

  function cleanup(): void {
    stop();
    clearTimeout(manualTimer);
    document.removeEventListener('visibilitychange', onVisibility);
  }
}

function finishCalibration(f: Flow, heardLow: number, heardHigh: number, failures: number): void {
  const { root, onDone } = f;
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
      h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(f, failed) }),
      ...(offerManual(failed, 0) ? manualChoiceNodes(f) : []),
      ...cancelNodes(f),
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
    h('button', { class: 'secondary', text: 'Tekrar dene', onclick: () => showCalibrate(f, failures) }),
    ...cancelNodes(f),
  );
}

/** Buttons for choosing the keyboard size by hand (no octave shift). */
function manualChoiceNodes(f: Flow): Node[] {
  const sizes = [49, 61, 76, 88] as const;
  return [
    h('p', { class: 'prompt', text: 'Ya da orgun kaç tuşlu olduğunu seç:' }),
    ...sizes.map((n) =>
      h('button', {
        class: 'secondary',
        text: `${n} tuş`,
        onclick: () => f.onDone({ range: manualRange(n), heardLow: null, heardHigh: null, manual: true }),
      }),
    ),
  ];
}

function showManualChoice(f: Flow, failures: number): void {
  show(
    f.root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(f, failures) }),
    ...manualChoiceNodes(f),
    ...cancelNodes(f),
  );
}

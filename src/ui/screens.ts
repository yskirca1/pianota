import { startMic, micErrorMessage, type MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import { manualRange, rangeFromCalibration, type KeyboardRange } from '../calibrate/range';
import { StableNote, ReleaseWait } from '../calibrate/stable';
import { noteLabelTr } from '../core/notes';
import { summarize, summaryText, type ItemResult } from '../testkit/metrics';
import { h, show, orgPanel } from './dom';
import { runTest, type TestDiagnostics } from './testScreen';

/** Keyboard range plus how it was obtained (shown in the result text). */
type Calibration = {
  range: KeyboardRange;
  heardLow: number | null;
  heardHigh: number | null;
  manual: boolean;
};

/** Result texts of the runs in this page session (not persisted). */
const pastRuns: string[] = [];

/** Failed calibrations before the manual keyboard-size choice is offered. */
const MANUAL_AFTER_FAILURES = 2;

// ---- Wake Lock (best effort; unsupported or refused is silently ignored) ----

type WakeLockSentinelLike = { released: boolean; release(): Promise<void> };
let wakeLock: WakeLockSentinelLike | null = null;
let wakeWanted = false;

async function requestWakeLock(): Promise<void> {
  wakeWanted = true;
  try {
    const wl = (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<WakeLockSentinelLike> } })
      .wakeLock;
    if (wl && (!wakeLock || wakeLock.released)) wakeLock = await wl.request('screen');
  } catch {
    // Not supported / not allowed: the test still works, the screen may just dim.
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && wakeWanted) void requestWakeLock();
});

// ---- Screens ----

export function startApp(root: HTMLElement): void {
  showStart(root);
}

function showStart(root: HTMLElement): void {
  const error = h('p', { class: 'error' });
  const button = h('button', { class: 'primary', text: 'Başla' });
  button.addEventListener('click', async () => {
    button.disabled = true;
    error.textContent = '';
    let mic: MicHandle;
    try {
      // startMic creates the AudioContext only after getUserMedia resolves, i.e.
      // outside this tap's user gesture; it calls ctx.resume() itself, and the
      // calibration and test screens resume it again when needed.
      mic = await startMic();
    } catch (err) {
      error.textContent = micErrorMessage(err);
      button.disabled = false;
      return;
    }
    void requestWakeLock();
    showCalibrate(root, mic);
  });
  show(
    root,
    h('h1', { text: 'Pianota' }),
    orgPanel([
      h('p', { class: 'line', text: 'Mikrofon testi' }),
      h('p', { class: 'small', text: 'Telefon orgu dinleyip doğru tuşa basıp basmadığını söyleyecek.' }),
    ]),
    h('p', { text: 'Telefonu orgun nota sehpasına koy. Orgda piyano sesini seç; otomatik ritim ve eşlik kapalı olsun.' }),
    button,
    error,
  );
}

function showCalibrate(root: HTMLElement, mic: MicHandle, failures = 0): void {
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
            showManualChoice(root, mic, failures);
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
    finishCalibration(root, mic, low, midi, failures);
  });

  function cleanup(): void {
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
  }
}

function finishCalibration(
  root: HTMLElement,
  mic: MicHandle,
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
      h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic, failed) }),
      ...(failed >= MANUAL_AFTER_FAILURES ? manualChoiceNodes(root, mic) : []),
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
    h('button', { class: 'primary', text: 'Devam', onclick: () => startTest(root, mic, calib) }),
    h('button', { class: 'secondary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic, failures) }),
  );
}

/** Buttons for choosing the keyboard size by hand (no octave shift). */
function manualChoiceNodes(root: HTMLElement, mic: MicHandle): Node[] {
  const sizes = [49, 61, 76, 88] as const;
  return [
    h('p', { class: 'prompt', text: 'Ya da orgun kaç tuşlu olduğunu seç:' }),
    ...sizes.map((n) =>
      h('button', {
        class: 'secondary',
        text: `${n} tuş`,
        onclick: () => startTest(root, mic, { range: manualRange(n), heardLow: null, heardHigh: null, manual: true }),
      }),
    ),
  ];
}

function showManualChoice(root: HTMLElement, mic: MicHandle, failures: number): void {
  show(
    root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic, failures) }),
    ...manualChoiceNodes(root, mic),
  );
}

function startTest(root: HTMLElement, mic: MicHandle, calib: Calibration): void {
  void mic.ctx.resume();
  runTest(root, mic, calib.range, Date.now(), (results, diag) => showSummary(root, mic, calib, results, diag));
}

function showSummary(
  root: HTMLElement,
  mic: MicHandle,
  calib: Calibration,
  results: ItemResult[],
  diag: TestDiagnostics,
): void {
  const s = summarize(results);
  pastRuns.push(
    summaryText(s, calib.range, navigator.userAgent, results, {
      heardLow: calib.heardLow,
      heardHigh: calib.heardHigh,
      manual: calib.manual,
      avgRms: diag.avgRms,
      avgLatencyMs: diag.avgLatencyMs,
      avgFrameMs: diag.avgFrameMs,
    }),
  );
  const line = (label: string, pass: boolean) =>
    h('p', { class: `verdict ${pass ? 'pass' : 'fail'}` }, [
      h('span', { class: 'mark', text: pass ? '✓' : '✗' }),
      document.createTextNode(` ${label}: ${pass ? 'GEÇTİ' : 'KALDI'}`),
    ]);
  const text = h('textarea', { class: 'result' });
  text.readOnly = true;
  // Every run of this session, oldest first, so all of them get sent together.
  text.value = pastRuns.map((t, i) => `--- Test ${i + 1} ---\n${t}`).join('\n\n');
  text.rows = 10;
  const copyInfo = h('p', { class: 'muted' });
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      copyInfo.textContent = 'Kopyalandı.';
    } catch {
      text.focus();
      text.select();
      copyInfo.textContent = 'Otomatik kopyalanamadı. Kutudaki metni seçip kopyala.';
    }
  };
  show(
    root,
    h('h1', { text: `Sonuç (Test ${pastRuns.length})` }),
    orgPanel([line('Tek el', s.passSingle), line('İki el', s.passDual)]),
    h('p', {
      class: 'muted',
      text: 'Testi 2–3 kez tekrarla ve kutudaki tüm sonuçları birlikte gönder.',
    }),
    text,
    h('button', { class: 'primary', text: 'Sonuçları kopyala', onclick: () => void copy() }),
    copyInfo,
    h('button', { class: 'secondary', text: 'Tekrar test et', onclick: () => startTest(root, mic, calib) }),
  );
}

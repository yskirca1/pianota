import { startMic, micErrorMessage, type MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import { rangeFromCalibration, type KeyboardRange } from '../calibrate/range';
import { StableNote, SilenceWait } from '../calibrate/stable';
import { noteNameTr } from '../core/notes';
import { summarize, summaryText, type ItemResult } from '../testkit/metrics';
import { h, show } from './dom';
import { runTest } from './testScreen';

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
      mic = await startMic(); // first await: keeps the iOS user-gesture for the AudioContext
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
    h('h1', { text: 'Pianota mikrofon testi' }),
    h('p', { text: 'Telefonu orgun nota sehpasına koy. Orgda otomatik ritim ve eşlik kapalı olsun.' }),
    button,
    error,
  );
}

function showCalibrate(root: HTMLElement, mic: MicHandle): void {
  const prompt = h('p', { class: 'prompt' });
  const heard = h('p', { class: 'heard', text: '–' });
  const info = h('p', { class: 'muted' });
  const setPrompt = (side: 'soldaki' | 'sağdaki') =>
    (prompt.innerHTML = `Orgun <strong>en ${side}</strong> tuşuna bas ve bırak.`);
  setPrompt('soldaki');
  show(root, h('h1', { text: 'Klavyeyi tanıyalım' }), prompt, h('p', { class: 'muted', text: 'Duyulan nota:' }), heard, info);

  const stable = new StableNote(6, 0.9);
  const silence = new SilenceWait(3);
  let phase: 'low' | 'release' | 'high' = 'low';
  let low = 0;

  const stop = startLoop(mic.analyser, () => [], (f) => {
    const d = f.dominant;
    heard.textContent = d && d.clarity >= 0.9 ? noteNameTr(d.midi) : '–';
    if (phase === 'release') {
      if (silence.push(d)) {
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
      silence.reset();
      info.textContent = `Sol tuş kaydedildi (${noteNameTr(midi)}). Tuşu bırak.`;
      return;
    }
    stop();
    finishCalibration(root, mic, low, midi);
  });
}

function finishCalibration(root: HTMLElement, mic: MicHandle, heardLow: number, heardHigh: number): void {
  const r = rangeFromCalibration(heardLow, heardHigh);
  if ('error' in r) {
    show(
      root,
      h('h1', { text: 'Klavyeyi tanıyalım' }),
      h('p', { class: 'error', text: 'Tuşlar tam algılanamadı, tekrar deneyelim.' }),
      h('button', { class: 'primary', text: 'Tekrar dene', onclick: () => showCalibrate(root, mic) }),
    );
    return;
  }
  show(
    root,
    h('h1', { text: 'Klavyeyi tanıyalım' }),
    h('p', { class: 'ok', text: `${r.keyCount} tuşlu org bulundu` }),
    h('button', { class: 'primary', text: 'Devam', onclick: () => startTest(root, mic, r) }),
  );
}

function startTest(root: HTMLElement, mic: MicHandle, range: KeyboardRange): void {
  runTest(root, mic, range, Date.now(), (results) => showSummary(root, mic, range, results));
}

function showSummary(root: HTMLElement, mic: MicHandle, range: KeyboardRange, results: ItemResult[]): void {
  const s = summarize(results);
  const line = (label: string, pass: boolean) =>
    h('p', { class: `verdict ${pass ? 'pass' : 'fail'}` }, [
      h('span', { class: 'mark', text: pass ? '✓' : '✗' }),
      document.createTextNode(` ${label}: ${pass ? 'GEÇTİ' : 'KALDI'}`),
    ]);
  const text = h('textarea', { class: 'result' });
  text.readOnly = true;
  text.value = summaryText(s, range, navigator.userAgent, results);
  text.rows = 8;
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
    h('h1', { text: 'Sonuç' }),
    line('Tek el', s.passSingle),
    line('İki el', s.passDual),
    text,
    h('button', { class: 'primary', text: 'Sonucu kopyala', onclick: () => void copy() }),
    copyInfo,
    h('button', { class: 'secondary', text: 'Tekrar test et', onclick: () => startTest(root, mic, range) }),
  );
}

import { startMic, micErrorMessage, type MicHandle } from '../audio/mic';
import { saveCalibration, type Calibration } from '../app/calibrationStore';
import { summarize, summaryText, type ItemResult } from '../testkit/metrics';
import { h, show, orgPanel } from './dom';
import { runCalibration } from './calibration';
import { runTest, type TestDiagnostics } from './testScreen';

/** Result texts of the runs in this page session (not persisted). */
const pastRuns: string[] = [];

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
    runCalibration(root, mic, (c) => {
      saveCalibration(localStorage, c);
      startTest(root, mic, c);
    });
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

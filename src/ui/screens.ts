import { startMic, micIsDead, type MicHandle } from '../audio/mic';
import { saveCalibration, loadCalibration, type Calibration } from '../app/calibrationStore';
import { loadSongs, songVersion } from '../songs/library';
import type { Song } from '../songs/types';
import { ProgressStore } from '../practice/progress';
import { summarize, summaryText, type ItemResult } from '../testkit/metrics';
import { h, show, orgPanel } from './dom';
import { runCalibration } from './calibration';
import { runTest, type TestDiagnostics } from './testScreen';
import { showHome } from './home';
import { showSong, type SongChoice } from './songScreen';
import { runPractice } from './practiceScreen';
import { showResult } from './resultScreen';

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

// ---- One microphone for the whole app session ----

let mic: MicHandle | null = null;

/**
 * Returns the app's microphone, starting it on first use. When called from a tap
 * handler before any other await, getUserMedia runs inside the user gesture (iOS).
 */
async function getMic(): Promise<MicHandle> {
  if (mic && micIsDead(mic)) {
    // Closed context or ended track (OS took the mic, device unplugged): start afresh
    // in this same tap. micIsDead is synchronous, so getUserMedia stays in the gesture.
    mic.stop();
    mic = null;
  }
  if (!mic) {
    mic = await startMic();
    // startMic creates the AudioContext only after getUserMedia resolves, i.e.
    // outside the tap's user gesture; it calls ctx.resume() itself, and the
    // screens resume it again when needed.
    void requestWakeLock();
  }
  return mic;
}

/** Saved calibration, or runs calibration first (and saves it); `onCancel` if the user backs out. */
function withCalibration(
  root: HTMLElement,
  m: MicHandle,
  then: (c: Calibration) => void,
  onCancel: () => void,
): void {
  const saved = loadCalibration(localStorage);
  if (saved) return then(saved);
  runCalibration(
    root,
    m,
    (c) => {
      saveCalibration(localStorage, c);
      then(c);
    },
    onCancel,
  );
}

// ---- Screens ----

const songs = loadSongs();
const progress = new ProgressStore(localStorage);

export function startApp(root: HTMLElement): void {
  goHome(root);
}

function goHome(root: HTMLElement): void {
  showHome(root, {
    songs,
    progress,
    onSong: (song) => goSong(root, song),
    onRecalibrate: async () => {
      const m = await getMic();
      runCalibration(
        root,
        m,
        (c) => {
          saveCalibration(localStorage, c);
          goHome(root);
        },
        () => goHome(root),
      );
    },
    onMicTest: async () => {
      const m = await getMic();
      withCalibration(root, m, (c) => startTest(root, m, c), () => goHome(root));
    },
  });
}

function goSong(root: HTMLElement, song: Song, initial?: SongChoice): void {
  showSong(root, song, {
    progress,
    initial,
    onBack: () => goHome(root),
    onStart: async (choice) => {
      const m = await getMic();
      withCalibration(
        root,
        m,
        (c) => goPractice(root, m, c, song, choice),
        () => goSong(root, song, choice),
      );
    },
  });
}

function goPractice(root: HTMLElement, m: MicHandle, calib: Calibration, listed: Song, choice: SongChoice): void {
  const song = songVersion(listed, choice.length);
  runPractice(root, {
    song,
    hands: choice.hands,
    mode: choice.mode,
    mic: m,
    range: calib.range,
    onQuit: () => goHome(root),
    onFinish: (result) => {
      const before = progress.get(song.id, choice.hands, choice.mode);
      const { improved } = progress.record(song.id, choice.hands, choice.mode, result);
      showResult(root, {
        song,
        result,
        // A first play only counts as a record if it earned at least one star.
        record: improved && (before !== null || result.stars > 0),
        // Re-check the mic in this tap; if it can't start, the song screen's Başla shows why.
        onReplay: () =>
          getMic().then(
            (fresh) => goPractice(root, fresh, calib, listed, choice),
            () => goSong(root, listed, choice),
          ),
        onList: () => goHome(root),
      });
    },
  });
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
    h('button', {
      class: 'secondary',
      text: 'Tekrar test et',
      onclick: () =>
        getMic().then(
          (fresh) => startTest(root, fresh, calib),
          () => goHome(root), // the home screen's Mikrofon testi shows the error
        ),
    }),
    h('button', { class: 'secondary', text: 'Ana ekrana dön', onclick: () => goHome(root) }),
  );
}

import type { MicHandle } from '../audio/mic';
import { startLoop } from '../audio/analyzer';
import type { KeyboardRange } from '../calibrate/range';
import type { FrameAnalysis } from '../detect/judge';
import { createJudge, HOP_MS } from '../detect/judgeConfig';
import type { Hands, Song } from '../songs/types';
import { buildSteps } from '../practice/steps';
import { PracticeSession, type Mode, type SessionResult } from '../practice/session';
import { keyboardLayout, stripStart } from './keyboardLayout';
import { songWindow, layoutBars, drawBars } from './noteLanes';
import { renderKeyboard, type Mark } from './keyboard';
import { h, show } from './dom';
import { octaveHint } from './format';
import { rhythmPressAction } from '../practice/rhythm';
import { DeadInputWatch, DEAD_INPUT_TEXT } from '../audio/deadInput';

const VIEW_BEATS = 4;
const CORRECT_SHOW_MS = 600;
const HINT_SHOW_MS = 1500;
const WRONG_SHOW_MS = 1000;
/** Clarity above which a dominant pitch counts as clearly heard (same as the judge). */
const CLEAR = 0.9;

export type PracticeOptions = {
  song: Song;
  hands: Hands;
  mode: Mode;
  mic: MicHandle;
  range: KeyboardRange;
  onFinish: (result: SessionResult) => void;
  onQuit: () => void;
};

/** Falling notes + keyboard + LCD; listens through the mic and drives a PracticeSession. */
export function runPractice(root: HTMLElement, o: PracticeOptions): void {
  const { song, mic, range } = o;
  const shift = range.shift;
  const steps = buildSteps(song, o.hands);
  const keys = keyboardLayout(range.low, range.high);
  const stripW = Math.min(14, keys.filter((k) => !k.black).length);
  const fixedX0 = songWindow(keys, steps, stripW);
  const judge = createJudge(range);
  const session = new PracticeSession(steps, o.mode, song.bpm, performance.now());

  const progress = h('span');
  const status = h('p', { class: 'status' });
  const resume = h('button', { class: 'primary', text: 'Devam' });
  resume.hidden = true;
  const canvas = h('canvas', { class: 'lanes' });
  const kb = h('div', { class: 'keys' });
  const quit = h('button', { class: 'secondary', text: 'Bitir' });
  // Wait mode only: step back (a step was accepted by mistake) or skip a step.
  const prev = h('button', { class: 'secondary', text: '◀ Önceki' });
  const next = h('button', { class: 'secondary', text: 'Sonraki ▶' });
  // Controls: ◀ Önceki | Bitir | Sonraki ▶ in wait mode, just Bitir in rhythm mode.
  const nav = h('div', { class: 'nav' }, o.mode === 'wait' ? [prev, quit, next] : [quit]);
  const lcd = h('div', { class: 'lcd' }, [
    h('p', { class: 'row' }, [h('span', { class: 'title', text: song.title }), progress]),
    status,
    resume,
  ]);
  // The whole screen is one org that fills the phone: portrait stacks LCD / falling
  // notes / keys / controls; landscape puts LCD + controls (side) left of notes + keys.
  const panel = h('div', { class: 'org practice' }, [h('div', { class: 'side' }, [lcd, nav]), canvas, kb]);
  show(root, panel);
  root.querySelector('main')?.classList.add('practice-screen');

  let phase: 'running' | 'paused' | 'done' = 'running';
  let currentIndex = -1;
  let x0 = Number.isFinite(fixedX0) ? fixedX0 : 0;
  let heardTarget: number[] = [];
  let lastHeard: number | null = null;
  let stopLoop: (() => void) | null = null;
  let raf = 0;
  let statusTimer: ReturnType<typeof setTimeout> | undefined;
  const dead = new DeadInputWatch();

  function setStatus(text: string, kind: '' | 'ok' | 'error', ms: number): void {
    clearTimeout(statusTimer);
    status.textContent = text;
    status.className = kind ? `status ${kind}` : 'status';
    if (ms > 0) {
      statusTimer = setTimeout(() => {
        status.textContent = '';
        status.className = 'status';
      }, ms);
    }
  }

  /** Points the judge, keyboard and counter at the session's active step when it changed. */
  function syncTarget(index: number, force = false): void {
    if (index === currentIndex && !force) return;
    currentIndex = index;
    lastHeard = null; // an octave hint only uses pitches heard for this step
    progress.textContent = `${Math.min(index + 1, steps.length)} / ${steps.length}`;
    prev.disabled = index === 0;
    const t = session.target();
    if (!t) {
      heardTarget = [];
      return;
    }
    heardTarget = t.notes.map((n) => n + shift);
    const step = steps[index];
    judge.setTarget(
      heardTarget,
      t.previous.map((n) => n + shift),
      step.sounding.map((n) => n + shift), // long notes from earlier steps still held
    );
    const notes = step.notes;
    if (!Number.isFinite(fixedX0)) x0 = stripStart(keys, notes.map((n) => n.midi), stripW);
    const marks = new Map<number, Mark>(notes.map((n) => [n.midi, n.hand]));
    renderKeyboard(kb, range, marks, x0);
  }

  function onFrame(f: FrameAnalysis): void {
    if (phase !== 'running') return;
    // Dead mic (RMS exactly 0 or context not running) for > 1 s: pause, ask to check it.
    const running = mic.ctx.state === 'running';
    if (dead.push(f.timeMs, f.rms, running)) {
      void mic.ctx.resume();
      return pause(DEAD_INPUT_TEXT);
    }
    if (f.rms === 0 || !running) return;
    const now = f.timeMs;
    // Rhythm: flush steps whose window has passed before judging this frame.
    let view = session.tick(now);
    syncTarget(view.index);
    if (view.finished) return finish();
    if (f.dominant && f.dominant.clarity >= CLEAR) lastHeard = f.dominant.midi;
    const r = judge.push(f);
    if (r.verdict === 'wrong') {
      session.onWrong();
      setStatus('Yanlış', 'error', WRONG_SHOW_MS);
      return;
    }
    if (r.verdict !== 'correct') return;
    const target = heardTarget;
    const win = session.stepWindow();
    session.onCorrect(now);
    view = session.tick(now);
    if (view.index === currentIndex) {
      // Rhythm mode ignored the press. Just before the window it stays pending (the judge
      // keeps saying correct until the window opens); earlier it must be struck again.
      if (!win || rhythmPressAction(now, win.openMs, win.closeMs) === 'retry') syncTarget(currentIndex, true);
      return;
    }
    const hint = r.octaveOff ? octaveHint(lastHeard, target) : null;
    if (hint) setStatus(hint, 'ok', HINT_SHOW_MS);
    else setStatus('Doğru!', 'ok', CORRECT_SHOW_MS);
    syncTarget(view.index);
    if (view.finished) finish();
  }

  function draw(): void {
    if (phase !== 'running') return;
    const view = session.tick(performance.now());
    syncTarget(view.index);
    if (view.finished) return finish();
    drawBars(canvas, layoutBars(steps, view.states, keys, x0, stripW, view.beat, VIEW_BEATS, canvas.clientHeight));
    raf = requestAnimationFrame(draw);
  }

  function startRunning(): void {
    phase = 'running';
    dead.reset();
    void mic.ctx.resume(); // inside the Devam tap on resume (iOS)
    stopLoop = startLoop(mic.analyser, () => heardTarget, onFrame, HOP_MS);
    raf = requestAnimationFrame(draw);
  }

  function stopRunning(): void {
    stopLoop?.();
    stopLoop = null;
    cancelAnimationFrame(raf);
    clearTimeout(statusTimer);
  }

  function pause(message = 'Durdu. Hazır olunca Devam’a dokun.'): void {
    if (phase !== 'running') return;
    phase = 'paused';
    stopRunning();
    session.pause(performance.now());
    setStatus(message, '', 0);
    resume.hidden = false;
  }

  function leave(): void {
    phase = 'done';
    stopRunning();
    document.removeEventListener('visibilitychange', onVisibility);
  }

  function finish(): void {
    if (phase === 'done') return;
    leave();
    o.onFinish(session.result());
  }

  function onVisibility(): void {
    if (document.visibilityState === 'hidden') pause();
  }

  resume.addEventListener('click', () => {
    if (phase !== 'paused') return;
    resume.hidden = true;
    setStatus('', '', 0);
    session.resume(performance.now());
    syncTarget(session.tick(performance.now()).index, true); // fresh judge state after the break
    startRunning();
  });
  /** Önceki / Sonraki: move the session, then point the judge at the new step afresh. */
  function navigate(move: (now: number) => boolean): void {
    if (phase !== 'running') return;
    const now = performance.now();
    if (!move(now)) return;
    setStatus('', '', 0);
    const view = session.tick(now);
    syncTarget(view.index, true);
    if (view.finished) finish();
  }
  prev.addEventListener('click', () => navigate((now) => session.back(now)));
  next.addEventListener('click', () => navigate((now) => session.skip(now)));
  quit.addEventListener('click', () => {
    leave();
    o.onQuit();
  });
  document.addEventListener('visibilitychange', onVisibility);

  syncTarget(0);
  startRunning();
}

import { hasHands } from '../songs/library';
import { HANDS_LABELS, type Hands, type Song } from '../songs/types';
import { buildSteps } from '../practice/steps';
import type { Mode } from '../practice/session';
import type { ProgressStore } from '../practice/progress';
import { playSteps } from '../audio/listen';
import { micErrorMessage } from '../audio/mic';
import { h, show, orgPanel } from './dom';
import { starText, percentText } from './format';

export type SongChoice = { hands: Hands; mode: Mode };

export type SongOptions = {
  progress: ProgressStore;
  initial?: SongChoice;
  onBack: () => void;
  /** Starts practice; must call startMic() before any other await (iOS gesture rule). */
  onStart: (choice: SongChoice) => Promise<void>;
};

const MODE_LABELS: Record<Mode, string> = { wait: 'Bekleme', rhythm: 'Ritimle çal' };

/** Song details: hand and mode choice with the best result, listen, start. */
export function showSong(root: HTMLElement, song: Song, o: SongOptions): void {
  const handOptions = (Object.keys(HANDS_LABELS) as Hands[]).filter((x) => hasHands(song, x));
  let hands: Hands = o.initial && handOptions.includes(o.initial.hands) ? o.initial.hands : 'right';
  let mode: Mode = o.initial?.mode ?? 'wait';
  let stopListen: (() => void) | null = null;

  const handTabs = h('div', { class: 'tabs' });
  const modeTabs = h('div', { class: 'tabs' });
  const best = h('p', { class: 'muted' });
  const error = h('p', { class: 'error' });
  const listen = h('button', { class: 'secondary', text: 'Dinle' });
  const start = h('button', { class: 'primary', text: 'Başla' });

  const tab = (label: string, on: boolean, pick: () => void) =>
    h('button', { class: `tab${on ? ' on' : ''}`, text: label, onclick: pick });

  const stopPlaying = () => {
    stopListen?.();
    stopListen = null;
    listen.textContent = 'Dinle';
  };

  function render(): void {
    handTabs.replaceChildren(
      ...handOptions.map((x) => tab(HANDS_LABELS[x], x === hands, () => { hands = x; stopPlaying(); render(); })),
    );
    modeTabs.replaceChildren(
      ...(Object.keys(MODE_LABELS) as Mode[]).map((m) =>
        tab(MODE_LABELS[m], m === mode, () => { mode = m; render(); }),
      ),
    );
    const b = o.progress.get(song.id, hands, mode);
    best.textContent = b ? `En iyi: ${starText(b.stars)} ${percentText(b.accuracy)}` : 'Henüz çalınmadı.';
  }

  listen.addEventListener('click', () => {
    if (stopListen) return stopPlaying();
    listen.textContent = 'Durdur';
    stopListen = playSteps(buildSteps(song, hands), song.bpm, () => {
      stopListen = null;
      listen.textContent = 'Dinle';
    });
  });

  start.addEventListener('click', async () => {
    stopPlaying();
    start.disabled = true;
    error.textContent = '';
    try {
      await o.onStart({ hands, mode });
    } catch (err) {
      error.textContent = micErrorMessage(err);
      start.disabled = false;
    }
  });

  const back = h('button', {
    class: 'secondary',
    text: 'Şarkı listesi',
    onclick: () => {
      stopPlaying();
      o.onBack();
    },
  });

  render();
  show(
    root,
    orgPanel([
      h('p', { class: 'line', text: song.title }),
      song.composer ? h('p', { class: 'small', text: song.composer }) : null,
    ].filter((n): n is HTMLParagraphElement => n !== null)),
    h('p', { class: 'label', text: 'Hangi el?' }),
    handTabs,
    h('p', { class: 'label', text: 'Nasıl çalalım?' }),
    modeTabs,
    best,
    h('p', { class: 'muted', text: 'Telefonu orgun nota sehpasına koy. Orgda piyano sesini seç; otomatik ritim ve eşlik kapalı olsun.' }),
    listen,
    start,
    error,
    back,
  );
}

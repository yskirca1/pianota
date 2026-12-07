import { hasHands, loadSongs, songVersion } from '../songs/library';
import { songNumber } from './home';
import { HANDS_LABELS, type Hands, type Length, type Song } from '../songs/types';
import { buildSteps } from '../practice/steps';
import type { Mode } from '../practice/session';
import type { ProgressStore } from '../practice/progress';
import { playSteps } from '../audio/listen';
import { micErrorMessage } from '../audio/mic';
import { h, show, orgPanel } from './dom';
import { starText, percentText } from './format';

export type SongChoice = { hands: Hands; mode: Mode; length: Length };

export type SongOptions = {
  progress: ProgressStore;
  initial?: SongChoice;
  onBack: () => void;
  /** Starts practice; must call startMic() before any other await (iOS gesture rule). */
  onStart: (choice: SongChoice) => Promise<void>;
};

const MODE_LABELS: Record<Mode, string> = { wait: 'Bekleme', rhythm: 'Ritimle çal' };
const LENGTH_LABELS: Record<Length, string> = { short: 'Bilinen kısım', full: 'Tüm parça' };

/** Song details: hand and mode choice with the best result, listen, start. */
export function showSong(root: HTMLElement, song: Song, o: SongOptions): void {
  let length: Length = song.full && o.initial?.length === 'full' ? 'full' : 'short';
  const played = () => songVersion(song, length);
  const handOptions = () => (Object.keys(HANDS_LABELS) as Hands[]).filter((x) => hasHands(played(), x));
  let hands: Hands = o.initial && handOptions().includes(o.initial.hands) ? o.initial.hands : 'right';
  let mode: Mode = o.initial?.mode ?? 'wait';
  let stopListen: (() => void) | null = null;

  const handTabs = h('div', { class: 'tabs' });
  const modeTabs = h('div', { class: 'tabs' });
  const lengthTabs = h('div', { class: 'tabs' });
  const best = h('p', { class: 'small' });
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
    if (!handOptions().includes(hands)) hands = 'right'; // the other length may have no left hand
    lengthTabs.replaceChildren(
      ...(Object.keys(LENGTH_LABELS) as Length[]).map((x) =>
        tab(LENGTH_LABELS[x], x === length, () => { length = x; stopPlaying(); render(); }),
      ),
    );
    handTabs.replaceChildren(
      ...handOptions().map((x) => tab(HANDS_LABELS[x], x === hands, () => { hands = x; stopPlaying(); render(); })),
    );
    modeTabs.replaceChildren(
      ...(Object.keys(MODE_LABELS) as Mode[]).map((m) =>
        tab(MODE_LABELS[m], m === mode, () => { mode = m; render(); }),
      ),
    );
    const b = o.progress.get(played().id, hands, mode);
    best.textContent = b ? `En iyi: ${starText(b.stars)} ${percentText(b.accuracy)}` : 'Henüz çalınmadı.';
  }

  listen.addEventListener('click', () => {
    if (stopListen) return stopPlaying();
    listen.textContent = 'Durdur';
    const p = played();
    stopListen = playSteps(buildSteps(p, hands), p.bpm, () => {
      stopListen = null;
      listen.textContent = 'Dinle';
    });
  });

  start.addEventListener('click', async () => {
    stopPlaying();
    start.disabled = true;
    error.textContent = '';
    try {
      await o.onStart({ hands, mode, length });
    } catch (err) {
      error.textContent = micErrorMessage(err);
      start.disabled = false;
    }
  });

  const back = h('button', {
    class: 'back',
    text: '‹ Şarkılar',
    onclick: () => {
      stopPlaying();
      o.onBack();
    },
  });

  render();
  const org = orgPanel(
      [
        h('div', { class: 'bank-head' }, [
          h('p', { class: 'line', text: song.title }),
          h('p', { class: 'small', text: songNumber(loadSongs(), song) }),
        ]),
        ...(song.composer ? [h('p', { class: 'small', text: song.composer })] : []),
        ...(song.unverified
          ? [h('p', { class: 'small', text: 'Ezberden yazıldı, kontrol edilmedi: önce Dinle.' })]
          : []),
        best,
      ],
      [
        h('div', { class: 'panel' }, [
          ...(song.full
            ? [h('div', { class: 'panel-group' }, [h('span', { class: 'panel-print', text: 'Ne kadarı?' }), lengthTabs])]
            : []),
          h('div', { class: 'panel-group' }, [h('span', { class: 'panel-print', text: 'Hangi el?' }), handTabs]),
          h('div', { class: 'panel-group' }, [h('span', { class: 'panel-print', text: 'Nasıl çalalım?' }), modeTabs]),
        ]),
        h('div', { class: 'start-row' }, [listen, start]),
      ],
  );
  org.classList.add('song-org'); // landscape: LCD left, choices + start right
  show(
    root,
    back,
    org,
    h('p', { class: 'hint', text: 'Telefonu orgun nota sehpasına koy. Orgda piyano sesini seç; otomatik ritim ve eşlik kapalı olsun.' }),
    error,
  );
}

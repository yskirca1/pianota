import { filterSongs } from '../songs/library';
import { CATEGORY_LABELS, type Category, type Song } from '../songs/types';
import type { ProgressStore } from '../practice/progress';
import { micErrorMessage } from '../audio/mic';
import { h, show } from './dom';
import { starText } from './format';

export type HomeOptions = {
  songs: Song[];
  progress: ProgressStore;
  onSong: (song: Song) => void;
  /** Both may start the microphone: they must call startMic() before any other await. */
  onRecalibrate: () => Promise<void>;
  onMicTest: () => Promise<void>;
};

// Filter choices survive navigation within the page session.
let category: Category | 'all' = 'all';
let hands: 'one' | 'two' = 'one';

/** Song list with category tabs, one/two-hand filter and links to calibration and the mic test. */
export function showHome(root: HTMLElement, o: HomeOptions): void {
  const present = new Set(o.songs.map((s) => s.category));
  if (category !== 'all' && !present.has(category)) category = 'all';

  const tabs = h('div', { class: 'tabs' });
  const handTabs = h('div', { class: 'tabs' });
  const list = h('div', { class: 'songs' });
  const error = h('p', { class: 'error' });

  const tab = (label: string, on: boolean, pick: () => void) =>
    h('button', { class: `tab${on ? ' on' : ''}`, text: label, onclick: pick });

  function render(): void {
    const cats = (Object.keys(CATEGORY_LABELS) as Category[]).filter((c) => present.has(c));
    tabs.replaceChildren(
      tab('Tümü', category === 'all', () => { category = 'all'; render(); }),
      ...cats.map((c) => tab(CATEGORY_LABELS[c], category === c, () => { category = c; render(); })),
    );
    handTabs.replaceChildren(
      tab('Tek el', hands === 'one', () => { hands = 'one'; render(); }),
      tab('İki el', hands === 'two', () => { hands = 'two'; render(); }),
    );
    const songs = filterSongs(o.songs, { category: category === 'all' ? undefined : category, hands });
    if (songs.length === 0) {
      list.replaceChildren(h('p', { class: 'muted', text: 'Bu kategoride henüz şarkı yok.' }));
      return;
    }
    list.replaceChildren(
      ...songs.map((s) =>
        h('button', { class: 'song', onclick: () => o.onSong(s) }, [
          h('span', { class: 'song-text' }, [
            h('span', { class: 'song-title', text: s.title }),
            s.composer ? h('span', { class: 'song-composer', text: s.composer }) : null,
          ]),
          h('span', { class: 'song-meta' }, [
            h('span', { class: 'stars', text: starText(o.progress.bestStars(s.id)) }),
            s.left !== undefined ? h('span', { class: 'badge', text: 'İki el' }) : null,
          ]),
        ]),
      ),
    );
  }

  const micAction = (label: string, run: () => Promise<void>) => {
    const b = h('button', { class: 'link', text: label });
    b.addEventListener('click', async () => {
      b.disabled = true;
      error.textContent = '';
      try {
        await run();
      } catch (err) {
        error.textContent = micErrorMessage(err);
        b.disabled = false;
      }
    });
    return b;
  };

  render();
  show(
    root,
    h('h1', { text: 'Pianota' }),
    tabs,
    handTabs,
    list,
    h('div', { class: 'links' }, [
      micAction('Klavyeyi yeniden tanıt', o.onRecalibrate),
      micAction('Mikrofon testi', o.onMicTest),
    ]),
    error,
  );
}

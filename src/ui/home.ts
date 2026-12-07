import { filterSongs } from '../songs/library';
import { CATEGORY_LABELS, type Category, type Song } from '../songs/types';
import type { ProgressStore } from '../practice/progress';
import { micErrorMessage } from '../audio/mic';
import { h, show, orgPanel } from './dom';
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
let query = '';

/** Song list with category tabs, one/two-hand filter and links to calibration and the mic test. */
export function showHome(root: HTMLElement, o: HomeOptions): void {
  const present = new Set(o.songs.map((s) => s.category));
  if (category !== 'all' && !present.has(category)) category = 'all';

  const tabs = h('div', { class: 'tabs scroll' }); // one row that scrolls sideways
  const handTabs = h('div', { class: 'tabs' });
  const list = h('div', { class: 'songs' });
  const error = h('p', { class: 'error' });
  const search = h('input', { class: 'search' });
  search.type = 'search';
  search.placeholder = 'Şarkı veya besteci ara';
  search.enterKeyHint = 'search';
  search.autocomplete = 'off';
  search.setAttribute('aria-label', 'Şarkı ara');
  search.value = query;
  search.addEventListener('input', () => {
    query = search.value;
    render();
  });
  // Enter closes the phone keyboard so the results are visible.
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') search.blur(); });

  const tab = (label: string, on: boolean, pick: () => void) =>
    h('button', { class: `tab${on ? ' on' : ''}`, text: label, onclick: pick });
  // Picking a category leaves the search.
  const catTab = (label: string, on: boolean, pick: () => void) =>
    tab(label, on && query.trim() === '', () => {
      query = '';
      search.value = '';
      pick();
    });

  function render(): void {
    const cats = (Object.keys(CATEGORY_LABELS) as Category[]).filter((c) => present.has(c));
    tabs.replaceChildren(
      catTab('Tümü', category === 'all', () => { category = 'all'; render(); }),
      ...cats.map((c) => catTab(CATEGORY_LABELS[c], category === c, () => { category = c; render(); })),
    );
    handTabs.replaceChildren(
      tab('Tek el', hands === 'one', () => { hands = 'one'; render(); }),
      tab('İki el', hands === 'two', () => { hands = 'two'; render(); }),
    );
    const searching = query.trim().length > 0;
    const songs = filterSongs(o.songs, { category: category === 'all' ? undefined : category, hands, query });
    if (songs.length === 0) {
      const text = searching
        ? `"${query.trim()}" bulunamadı. Başka bir ad dene.`
        : 'Bu seçimde şarkı yok. Başka bir kategori seç.';
      list.replaceChildren(h('p', { class: 'empty', text }));
      return;
    }
    list.replaceChildren(
      ...songs.map((s) =>
        h('button', { class: 'song', onclick: () => o.onSong(s) }, [
          h('span', { class: 'song-no', text: songNumber(o.songs, s) }),
          h('span', { class: 'song-text' }, [
            h('span', { class: 'song-title', text: s.title }),
            s.composer ? h('span', { class: 'song-composer', text: s.composer }) : null,
          ]),
          h('span', { class: 'song-meta' }, [
            stars(o.progress.bestStars(s.id)),
            s.unverified ? h('span', { class: 'badge warn', text: 'Kontrol edilmedi' }) : null,
            s.full || s.complete ? h('span', { class: 'badge full', text: 'Tüm parça' }) : null,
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
  const count = o.songs.length;
  show(
    root,
    orgPanel(
      [
        h('div', { class: 'bank-head' }, [
          h('p', { class: 'line brand', text: 'Pianota' }),
          h('p', { class: 'small', text: `${count} şarkı` }),
        ]),
        h('p', { class: 'small', text: 'Bir şarkı seç, ekrandaki tuşlara bakarak çal.' }),
      ],
      [
        h('div', { class: 'panel' }, [
          search,
          h('div', { class: 'panel-group' }, [h('span', { class: 'panel-print', text: 'Kategori' }), tabs]),
          h('div', { class: 'panel-group' }, [h('span', { class: 'panel-print', text: 'Eller' }), handTabs]),
        ]),
      ],
    ),
    list,
    h('div', { class: 'links' }, [
      micAction('Klavyeyi yeniden tanıt', o.onRecalibrate),
      micAction('Mikrofon testi', o.onMicTest),
    ]),
    error,
  );
}

/** The org's song-bank number ("001"), stable: the song's place in the full list. */
export function songNumber(all: Song[], s: Song): string {
  return String(all.indexOf(s) + 1).padStart(3, '0');
}

function stars(n: number): HTMLElement {
  return h('span', { class: n > 0 ? 'stars' : 'stars none', text: starText(n) });
}

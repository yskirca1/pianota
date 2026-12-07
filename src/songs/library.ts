import type { Category, Hands, Length, Song } from './types';
import { handBeats, parseHand } from './notation';

const MIN_MIDI = 36;
const MAX_MIDI = 84;

/** Boş dizi = geçerli. Dosya adı kontrolü loadSongs'ta yapılır. */
export function validateSong(s: Song): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9-]+$/.test(s.id)) errors.push(`Kimlik yalnızca küçük harf, rakam ve tire içermeli: "${s.id}"`);
  if (!(s.bpm >= 40 && s.bpm <= 200)) errors.push(`Tempo 40–200 arasında olmalı: ${s.bpm}`);

  const lengths: Record<string, number> = {};
  for (const [name, text] of [['right', s.right], ['left', s.left]] as const) {
    if (text === undefined) continue;
    const label = name === 'right' ? 'Sağ el' : 'Sol el';
    try {
      const ev = parseHand(text);
      for (const e of ev) {
        if (e.midi < MIN_MIDI || e.midi > MAX_MIDI) {
          errors.push(`${label}: nota aralık dışı (${e.midi}); 36–84 arasında olmalı`);
          break;
        }
      }
      lengths[name] = handBeats(text);
    } catch (err) {
      errors.push(`${label} çözülemedi: ${(err as Error).message}`);
    }
  }
  if (s.left !== undefined && lengths.right !== undefined && lengths.left !== undefined && Math.abs(lengths.right - lengths.left) >= 1e-6) {
    errors.push(`Toplam vuruş eşit değil: sağ el ${lengths.right}, sol el ${lengths.left}`);
  }
  if (s.full) {
    for (const e of validateSong({ ...songVersion(s, 'full'), full: undefined })) errors.push(`Tam parça: ${e}`);
  }
  return errors;
}

/**
 * The song as it is played at that length. The full piece gets its own id so its
 * best result is kept apart from the short part's.
 */
export function songVersion(s: Song, length: Length): Song {
  if (length === 'short' || !s.full) return s;
  return { ...s, id: `${s.id}--tam`, bpm: s.full.bpm ?? s.bpm, right: s.full.right, left: s.full.left, full: undefined };
}

export function loadSongs(): Song[] {
  const files = import.meta.glob<{ default: Song } | Song>('./data/*.json', { eager: true });
  const songs: Song[] = [];
  for (const [path, mod] of Object.entries(files)) {
    const song = ((mod as { default?: Song }).default ?? mod) as Song;
    const file = path.split('/').pop()!;
    if (song.id !== file.replace(/\.json$/, '')) {
      throw new Error(`Şarkı kimliği dosya adıyla eşleşmiyor: ${file} (id: "${song.id}")`);
    }
    const problems = validateSong(song);
    if (problems.length > 0) {
      throw new Error(`Şarkı geçersiz (${song.id}): ${problems.join('; ')}`);
    }
    songs.push(song);
  }
  return songs.sort((a, b) => a.title.localeCompare(b.title, 'tr'));
}

export function hasHands(s: Song, h: Hands): boolean {
  return h === 'right' ? true : s.left !== undefined;
}

/** Lower-case, Turkish-aware, without accents or punctuation: "Für Elise" ~ "fur elise". */
export function searchKey(text: string): string {
  return text
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** A search looks through every category; every word typed must appear somewhere. */
export function filterSongs(
  songs: Song[],
  f: { category?: Category; hands?: 'one' | 'two'; query?: string },
): Song[] {
  const words = searchKey(f.query ?? '').split(' ').filter((w) => w.length > 0);
  if (words.length > 0) {
    return songs.filter((s) => {
      if (f.hands === 'two' && s.left === undefined) return false;
      const hay = searchKey([s.title, s.aka ?? '', s.composer ?? ''].join(' '));
      return words.every((w) => hay.includes(w));
    });
  }
  return songs.filter((s) => (f.category === undefined || s.category === f.category) && (f.hands !== 'two' || s.left !== undefined));
}

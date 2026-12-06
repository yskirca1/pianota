import type { Category, Hands, Song } from './types';
import { parseHand } from './notation';

const MIN_MIDI = 36;
const MAX_MIDI = 84;

function totalBeats(text: string): number {
  const ev = parseHand(text);
  const last = ev[ev.length - 1];
  return last ? last.beat + last.beats : 0;
}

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
      lengths[name] = totalBeats(text);
    } catch (err) {
      errors.push(`${label} çözülemedi: ${(err as Error).message}`);
    }
  }
  if (s.left !== undefined && lengths.right !== undefined && lengths.left !== undefined && lengths.right !== lengths.left) {
    errors.push(`Toplam vuruş eşit değil: sağ el ${lengths.right}, sol el ${lengths.left}`);
  }
  return errors;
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

export function filterSongs(songs: Song[], f: { category?: Category; hands?: 'one' | 'two' }): Song[] {
  return songs.filter((s) => (f.category === undefined || s.category === f.category) && (f.hands !== 'two' || s.left !== undefined));
}

import { describe, it, expect } from 'vitest';
import { loadSongs, validateSong, hasHands, filterSongs, searchKey, songVersion } from '../src/songs/library';

describe('library', () => {
  const songs = loadSongs();
  it('üç şarkıyı yükler ve hepsi geçerlidir', () => {
    const ids = songs.map((s) => s.id);
    expect(ids).toEqual(expect.arrayContaining(['fur-elise', 'neseye-ovgu', 'twinkle']));
    expect(new Set(ids).size).toBe(ids.length); // no duplicate ids
    for (const s of songs) expect(validateSong(s)).toEqual([]);
  });
  it('doğrulama hataları', () => {
    expect(validateSong({ ...songs[0], right: 'C1/1' })[0]).toMatch(/36/);
    expect(
      validateSong({ id: 'x', title: 'x', category: 'klasik', bpm: 100, right: 'C4/4', left: 'C3/2' })[0],
    ).toMatch(/vuruş/);
    expect(
      validateSong({ id: 'x', title: 'x', category: 'klasik', bpm: 100, right: 'C4/4', left: 'C3/2 r/2' }),
    ).toEqual([]);
    expect(validateSong({ ...songs[0], id: 'Bad Id' }).length).toBeGreaterThan(0);
    expect(validateSong({ ...songs[0], bpm: 300 }).length).toBeGreaterThan(0);
    expect(validateSong({ ...songs[0], right: 'zz' }).length).toBeGreaterThan(0);
  });
  it('hasHands ve filterSongs', () => {
    const twinkle = songs.find((s) => s.id === 'twinkle')!;
    expect(hasHands(twinkle, 'right')).toBe(true);
    expect(hasHands(twinkle, 'left')).toBe(false);
    expect(hasHands(twinkle, 'both')).toBe(false);
    const two = filterSongs(songs, { hands: 'two' });
    expect(two.map((s) => s.id)).toEqual(expect.arrayContaining(['fur-elise', 'neseye-ovgu']));
    expect(two.every((s) => s.left !== undefined)).toBe(true);
    expect(two.some((s) => s.id === 'twinkle')).toBe(false);
    expect(filterSongs(songs, { hands: 'one' })).toHaveLength(songs.length); // every song has a right hand
    expect(filterSongs(songs, { category: 'klasik' }).every((s) => s.category === 'klasik')).toBe(true);
  });
  it('arama: orijinal ad, Türkçe ad, besteci; aksan ve büyük harf fark etmez', () => {
    const ids = (q: string) => filterSongs(songs, { query: q, category: 'meme' }).map((s) => s.id);
    expect(ids('moonlight')).toContain('ay-isigi'); // search ignores the category
    expect(ids('ay işığı')).toContain('ay-isigi');
    expect(ids('AY ISIGI')).toContain('ay-isigi');
    expect(ids('fur elise')).toContain('fur-elise');
    expect(ids('beethoven sonata')).toEqual(['ay-isigi']);
    expect(ids('zzzz')).toEqual([]);
    expect(searchKey('  Für  Élise! ')).toBe('fur elise');
    expect(searchKey('İSTİKLAL ılık')).toBe('istiklal ilik');
  });
  it('tüm parça: ayrı kimlik, kendi temposu, kendi doğrulaması', () => {
    const base = { id: 'x', title: 'X', category: 'klasik' as const, bpm: 100, right: 'C4/1', left: 'C3/1' };
    const withFull = { ...base, full: { right: 'C4/1 D4/1', bpm: 80 } };
    expect(songVersion(withFull, 'short')).toBe(withFull);
    expect(songVersion(base, 'full')).toBe(base); // no full piece: the short one
    const f = songVersion(withFull, 'full');
    expect(f).toMatchObject({ id: 'x--tam', bpm: 80, right: 'C4/1 D4/1', left: undefined });
    expect(hasHands(f, 'left')).toBe(false);
    expect(validateSong(withFull)).toEqual([]);
    expect(validateSong({ ...base, full: { right: 'C9/1' } }).join()).toContain('Tam parça');
    for (const s of songs) expect(validateSong(s)).toEqual([]);
  });
});

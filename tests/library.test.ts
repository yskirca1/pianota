import { describe, it, expect } from 'vitest';
import { loadSongs, validateSong, hasHands, filterSongs, searchKey } from '../src/songs/library';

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
});

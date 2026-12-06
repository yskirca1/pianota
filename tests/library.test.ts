import { describe, it, expect } from 'vitest';
import { loadSongs, validateSong, hasHands, filterSongs } from '../src/songs/library';

describe('library', () => {
  const songs = loadSongs();
  it('üç şarkıyı yükler ve hepsi geçerlidir', () => {
    expect(songs.map((s) => s.id).sort()).toEqual(['fur-elise', 'neseye-ovgu', 'twinkle']);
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
    expect(filterSongs(songs, { hands: 'two' }).map((s) => s.id).sort()).toEqual(['fur-elise', 'neseye-ovgu']);
    expect(filterSongs(songs, { hands: 'one' })).toHaveLength(3);
    expect(filterSongs(songs, { category: 'anime' })).toEqual([]);
  });
});

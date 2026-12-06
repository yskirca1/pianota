import { describe, it, expect } from 'vitest';
import { buildSteps, songBeats } from '../src/practice/steps';
import { loadSongs } from '../src/songs/library';

const song = { id: 't', title: 't', category: 'klasik', bpm: 100, right: 'E4/1 D4/1 C4/2', left: 'C3/2 G2/2' } as const;

describe('buildSteps', () => {
  it('sağ el', () => {
    expect(buildSteps(song, 'right')).toEqual([
      { beat: 0, notes: [{ midi: 64, hand: 'right', beats: 1 }] },
      { beat: 1, notes: [{ midi: 62, hand: 'right', beats: 1 }] },
      { beat: 2, notes: [{ midi: 60, hand: 'right', beats: 2 }] },
    ]);
  });
  it('sol el', () => {
    expect(buildSteps(song, 'left').map((s) => s.notes.map((n) => n.midi))).toEqual([[48], [43]]);
  });
  it('iki el aynı vuruşta birleşir', () => {
    const both = buildSteps(song, 'both');
    expect(both.map((s) => [s.beat, s.notes.map((n) => `${n.hand}:${n.midi}`)])).toEqual([
      [0, ['left:48', 'right:64']],
      [1, ['right:62']],
      [2, ['left:43', 'right:60']],
    ]);
  });
  it('songBeats', () => {
    expect(songBeats(song)).toBe(4);
  });
  it('sol elsiz şarkıda sol/iki el hata verir', () => {
    const s = { ...song, left: undefined };
    expect(() => buildSteps(s, 'left')).toThrow();
    expect(() => buildSteps(s, 'both')).toThrow();
  });
  it('Für Elise iki el: adımda en fazla bir sol el notası', () => {
    const fe = loadSongs().find((s) => s.id === 'fur-elise')!;
    expect(buildSteps(fe, 'both').every((s) => s.notes.filter((n) => n.hand === 'left').length <= 1)).toBe(true);
  });
});

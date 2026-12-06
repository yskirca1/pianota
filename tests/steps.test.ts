import { describe, it, expect } from 'vitest';
import { buildSteps, songBeats } from '../src/practice/steps';
import { loadSongs } from '../src/songs/library';

const song = { id: 't', title: 't', category: 'klasik', bpm: 100, right: 'E4/1 D4/1 C4/2', left: 'C3/2 G2/2' } as const;

describe('buildSteps', () => {
  it('sağ el', () => {
    expect(buildSteps(song, 'right')).toEqual([
      { beat: 0, notes: [{ midi: 64, hand: 'right', beats: 1 }], sounding: [] },
      { beat: 1, notes: [{ midi: 62, hand: 'right', beats: 1 }], sounding: [] },
      { beat: 2, notes: [{ midi: 60, hand: 'right', beats: 2 }], sounding: [] },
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

  it('sounding: önceki adımlardan hâlâ çalan notalar (iki el)', () => {
    const both = buildSteps(song, 'both');
    // C3/2 at beat 0 still sounds at beat 1; nothing carries into beat 2.
    expect(both.map((s) => s.sounding)).toEqual([[], [48], []]);
  });
  it('sounding: Neşeye Övgü iki el, vuruş 1 → C3 (48) çalıyor', () => {
    const no = loadSongs().find((s) => s.id === 'neseye-ovgu')!;
    const steps = buildSteps(no, 'both');
    expect(steps.find((s) => s.beat === 1)!.sounding).toEqual([48]);
    expect(steps.filter((s) => s.beat > 0 && s.beat < 4).every((s) => s.sounding.join() === '48')).toBe(true);
    expect(steps.find((s) => s.beat === 0)!.sounding).toEqual([]);
  });
  it('sounding: Für Elise iki el, vuruş 5.5 → A2 (45) çalıyor', () => {
    const fe = loadSongs().find((s) => s.id === 'fur-elise')!;
    const steps = buildSteps(fe, 'both');
    expect(steps.find((s) => s.beat === 5.5)!.sounding).toEqual([45]);
    expect(steps.find((s) => s.beat === 4)!.sounding).toEqual([]);
  });
  it('sounding: tek el adımlarında boş', () => {
    for (const s of loadSongs()) {
      expect(buildSteps(s, 'right').every((st) => st.sounding.length === 0)).toBe(true);
    }
  });
  it('sounding: bu adımda yeniden basılan nota dahil edilmez', () => {
    const s = { ...song, right: 'C3/1 E4/1', left: 'C3/2' };
    expect(buildSteps(s, 'both').map((st) => st.sounding)).toEqual([[], [48]]);
    const t = { ...song, right: 'E4/1 C3/1', left: 'C3/2' };
    expect(buildSteps(t, 'both').map((st) => st.sounding)).toEqual([[], []]);
  });
});

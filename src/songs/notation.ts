import type { NoteEvent } from './types';

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`Geçersiz nota adı: "${name}"`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + SEMITONES[m[1]] + acc;
}

function scan(text: string): { events: NoteEvent[]; total: number } {
  const tokens = text.split(/\s+/).filter((t) => t.length > 0);
  const events: NoteEvent[] = [];
  let beat = 0;
  tokens.forEach((token, i) => {
    const fail = (why: string): never => {
      throw new Error(`Belirteç ${i + 1} ("${token}") geçersiz: ${why}`);
    };
    const parts = token.split('/');
    if (parts.length !== 2) return fail('<ad>/<vuruş> biçimi bekleniyor');
    const [name, len] = parts;
    if (!/^\d+(\.\d+)?$/.test(len)) return fail('vuruş pozitif sayı olmalı');
    const beats = Number(len);
    if (!(beats > 0)) return fail('vuruş pozitif olmalı');
    if (name !== 'r') {
      let midi: number;
      try {
        midi = noteToMidi(name);
      } catch {
        return fail('nota adı tanınmadı');
      }
      events.push({ beat, beats, midi });
    }
    beat += beats;
  });
  return { events, total: beat };
}

export function parseHand(text: string): NoteEvent[] {
  return scan(text).events;
}

/** Tüm belirteçlerin toplam süresi (sonda dinlenmeler dahil). */
export function handBeats(text: string): number {
  return scan(text).total;
}

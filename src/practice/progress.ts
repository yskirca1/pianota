import type { Hands } from '../songs/types';
import type { Mode, SessionResult } from './session';

export type Best = { stars: 0 | 1 | 2 | 3; accuracy: number };
type Data = Record<string, Record<string, Best>>;

const KEY = 'pianota.progress.v1';
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isBest = (v: unknown): v is Best => {
  if (!isObj(v)) return false;
  return (v.stars === 0 || v.stars === 1 || v.stars === 2 || v.stars === 3) && typeof v.accuracy === 'number';
};

/** Bozuk, yanlış biçimli ya da okunamayan veri boş kabul edilir. */
function load(storage: StorageLike): Data {
  try {
    const raw = storage.getItem(KEY);
    if (raw === null) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isObj(parsed)) return {};
    const data: Data = {};
    for (const [songId, entries] of Object.entries(parsed)) {
      if (!isObj(entries)) continue;
      const clean: Record<string, Best> = {};
      for (const [k, v] of Object.entries(entries)) if (isBest(v)) clean[k] = v;
      data[songId] = clean;
    }
    return data;
  } catch {
    return {};
  }
}

export class ProgressStore {
  constructor(private readonly storage: StorageLike) {}

  get(songId: string, hands: Hands, mode: Mode): Best | null {
    return load(this.storage)[songId]?.[`${hands}-${mode}`] ?? null;
  }

  record(songId: string, hands: Hands, mode: Mode, r: SessionResult): { best: Best; improved: boolean } {
    const data = load(this.storage);
    const key = `${hands}-${mode}`;
    const song = data[songId] ?? {};
    const old = song[key];
    const candidate: Best = { stars: r.stars, accuracy: r.accuracy };
    const improved =
      !old || candidate.stars > old.stars || (candidate.stars === old.stars && candidate.accuracy > old.accuracy);
    const best = improved ? candidate : old;
    data[songId] = { ...song, [key]: best };
    try {
      this.storage.setItem(KEY, JSON.stringify(data));
    } catch {
      // Yazma hatası (ör. kota) sessizce yutulur.
    }
    return { best, improved };
  }

  bestStars(songId: string): 0 | 1 | 2 | 3 {
    const song = load(this.storage)[songId];
    if (!song) return 0;
    let max: 0 | 1 | 2 | 3 = 0;
    for (const b of Object.values(song)) if (b.stars > max) max = b.stars;
    return max;
  }
}

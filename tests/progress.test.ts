import { describe, expect, test } from 'vitest';
import { ProgressStore } from '../src/practice/progress';
import { memoryStorage } from './helpers/memoryStorage';

const KEY = 'pianota.progress.v1';
const r2 = { total: 10, hit: 10, firstTry: 8, accuracy: 0.8, stars: 2 as const };
const r1 = { total: 10, hit: 10, firstTry: 7, accuracy: 0.7, stars: 1 as const };

describe('ProgressStore', () => {
  test('stores best per song/hands/mode and reports improvement', () => {
    const store = new ProgressStore(memoryStorage());
    expect(store.get('twinkle', 'right', 'wait')).toBeNull();
    expect(store.record('twinkle', 'right', 'wait', r2).improved).toBe(true);
    expect(store.record('twinkle', 'right', 'wait', r1).improved).toBe(false);
    expect(store.get('twinkle', 'right', 'wait')).toEqual({ stars: 2, accuracy: 0.8 });
    expect(store.bestStars('twinkle')).toBe(2);
  });

  test('equal stars with higher accuracy is an improvement', () => {
    const store = new ProgressStore(memoryStorage());
    store.record('s', 'left', 'rhythm', { ...r2, accuracy: 0.6 });
    const res = store.record('s', 'left', 'rhythm', { ...r2, accuracy: 0.9 });
    expect(res).toEqual({ best: { stars: 2, accuracy: 0.9 }, improved: true });
    const worse = store.record('s', 'left', 'rhythm', { ...r2, accuracy: 0.5 });
    expect(worse).toEqual({ best: { stars: 2, accuracy: 0.9 }, improved: false });
  });

  test('keys are separated by hands and mode', () => {
    const store = new ProgressStore(memoryStorage());
    store.record('s', 'right', 'wait', r1);
    expect(store.get('s', 'right', 'rhythm')).toBeNull();
    expect(store.get('s', 'both', 'wait')).toBeNull();
    expect(store.get('s', 'right', 'wait')).toEqual({ stars: 1, accuracy: 0.7 });
  });

  test('bestStars is max across keys and 0 when none', () => {
    const store = new ProgressStore(memoryStorage());
    expect(store.bestStars('nothing')).toBe(0);
    store.record('s', 'right', 'wait', r1);
    store.record('s', 'both', 'rhythm', { ...r2, stars: 3, accuracy: 1 });
    expect(store.bestStars('s')).toBe(3);
  });

  test('persists under the v1 key as JSON shaped { songId: { "hands-mode": Best } }', () => {
    const storage = memoryStorage();
    new ProgressStore(storage).record('s', 'right', 'wait', r2);
    expect(JSON.parse(storage.getItem(KEY)!)).toEqual({ s: { 'right-wait': { stars: 2, accuracy: 0.8 } } });
    // A new store over the same storage sees the saved data.
    expect(new ProgressStore(storage).get('s', 'right', 'wait')).toEqual({ stars: 2, accuracy: 0.8 });
  });

  test('broken JSON is treated as empty, without throwing', () => {
    const broken = memoryStorage();
    broken.setItem(KEY, '{oops');
    const store = new ProgressStore(broken);
    expect(store.bestStars('twinkle')).toBe(0);
    expect(store.get('twinkle', 'right', 'wait')).toBeNull();
    expect(store.record('twinkle', 'right', 'wait', r1).improved).toBe(true);
  });

  test('wrong shape is treated as empty', () => {
    const wrong = memoryStorage();
    wrong.setItem(KEY, JSON.stringify([1, 2, 3]));
    expect(new ProgressStore(wrong).bestStars('s')).toBe(0);
    const badEntry = memoryStorage();
    badEntry.setItem(KEY, JSON.stringify({ s: { 'right-wait': 'nope' } }));
    expect(new ProgressStore(badEntry).get('s', 'right', 'wait')).toBeNull();
  });

  test('storage read error is treated as empty', () => {
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {},
    };
    const store = new ProgressStore(throwing);
    expect(store.get('s', 'right', 'wait')).toBeNull();
    expect(store.bestStars('s')).toBe(0);
  });

  test('storage write error (quota) is swallowed; record still returns best', () => {
    const full = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    const store = new ProgressStore(full);
    expect(() => store.record('s', 'right', 'wait', r2)).not.toThrow();
    expect(store.record('s', 'right', 'wait', r2)).toEqual({ best: { stars: 2, accuracy: 0.8 }, improved: true });
  });
});

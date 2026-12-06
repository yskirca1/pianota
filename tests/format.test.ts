import { describe, it, expect } from 'vitest';
import { starText, percentText, octaveHint } from '../src/ui/format';

describe('format', () => {
  it('starText shows filled and empty stars', () => {
    expect(starText(0)).toBe('☆☆☆');
    expect(starText(2)).toBe('★★☆');
    expect(starText(3)).toBe('★★★');
  });

  it('percentText rounds and puts % first', () => {
    expect(percentText(0.867)).toBe('%87');
    expect(percentText(1)).toBe('%100');
  });

  it('octaveHint compares the heard pitch with the same-class target', () => {
    expect(octaveHint(72, [60])).toBe('Bir üst tuş grubunda çaldın');
    expect(octaveHint(48, [60])).toBe('Bir alt tuş grubunda çaldın');
    expect(octaveHint(48, [64, 60])).toBe('Bir alt tuş grubunda çaldın');
    expect(octaveHint(60, [60])).toBeNull();
    expect(octaveHint(61, [60])).toBeNull();
    expect(octaveHint(null, [60])).toBeNull();
  });
});

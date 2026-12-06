import type { KeyboardRange } from '../calibrate/range';
import { keyboardLayout, stripStart, type KeyRect } from './keyboardLayout';
import { noteNameTr } from '../core/notes';

export type Mark = 'target' | 'correct' | 'wrong' | 'right' | 'left';

const COLORS: Record<Mark, string> = {
  target: '#f2a900', correct: '#2a9a55', wrong: '#d43a3a', right: '#2f6fd6', left: '#e07a1f',
};

function svgKeys(keys: KeyRect[], x0: number, width: number, marks: Map<number, Mark>, labels: boolean): string {
  const h = 100;
  const fill = (k: KeyRect): string => {
    const m = marks.get(k.midi);
    return m ? COLORS[m] : k.black ? '#16171a' : '#fbfaf5';
  };
  const rect = (k: KeyRect): string =>
    `<rect x="${k.x - x0}" y="0" width="${k.w}" height="${k.black ? h * 0.6 : h}" fill="${fill(k)}" stroke="#2c2f34" stroke-width="0.05"/>`;
  const htmlLabel = (k: KeyRect): string =>
    `<span style="position:absolute;bottom:4px;left:${((k.x - x0) / width) * 100}%;width:${(1 / width) * 100}%;` +
    `text-align:center;font:700 12px \'Atkinson Hyperlegible Next\',sans-serif;color:#2c2f34;pointer-events:none">${noteNameTr(k.midi)}</span>`;
  const visible = keys.filter((k) => k.x + k.w > x0 && k.x < x0 + width);
  const whites = visible.filter((k) => !k.black);
  const blacks = visible.filter((k) => k.black);
  return (
    `<svg viewBox="0 0 ${width} ${h}" preserveAspectRatio="none" style="width:100%;height:100%;display:block">` +
    whites.map(rect).join('') + blacks.map(rect).join('') +
    `</svg>` +
    (labels ? whites.filter((k) => k.midi % 12 === 0 || marks.has(k.midi)).map(htmlLabel).join('') : '')
  );
}

/** Mini map of the whole keyboard on top, a 2-octave strip around the marked keys below. */
export function renderKeyboard(el: HTMLElement, range: KeyboardRange, marks: Map<number, Mark>, windowStart?: number): void {
  const keys = keyboardLayout(range.low, range.high);
  const totalWhite = keys.filter((k) => !k.black).length;
  const stripW = Math.min(14, totalWhite);
  const x0 = windowStart !== undefined && Number.isFinite(windowStart) ? windowStart : stripStart(keys, marks.keys(), stripW);
  el.innerHTML =
    `<div style="height:36px;margin-bottom:10px;opacity:.9">${svgKeys(keys, 0, totalWhite, marks, false)}</div>` +
    `<div style="height:140px;position:relative">${svgKeys(keys, x0, stripW, marks, true)}</div>`;
}

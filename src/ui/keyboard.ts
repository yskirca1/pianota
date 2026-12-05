import type { KeyboardRange } from '../calibrate/range';
import { keyboardLayout, type KeyRect } from './keyboardLayout';
import { noteNameTr } from '../core/notes';

type Mark = 'target' | 'correct' | 'wrong';

const COLORS: Record<Mark, string> = { target: '#f5b301', correct: '#3cb371', wrong: '#e5484d' };

function svgKeys(keys: KeyRect[], x0: number, width: number, marks: Map<number, Mark>, labels: boolean): string {
  const h = 100;
  const fill = (k: KeyRect): string => {
    const m = marks.get(k.midi);
    return m ? COLORS[m] : k.black ? '#222' : '#fff';
  };
  const rect = (k: KeyRect): string =>
    `<rect x="${k.x - x0}" y="0" width="${k.w}" height="${k.black ? h * 0.6 : h}" fill="${fill(k)}" stroke="#333" stroke-width="0.04"/>`;
  const label = (k: KeyRect): string =>
    labels && !k.black && (k.midi % 12 === 0 || marks.has(k.midi))
      ? `<text x="${k.x - x0 + 0.5}" y="${h - 4}" font-size="0.4" text-anchor="middle" fill="#000">${noteNameTr(k.midi)}</text>`
      : '';
  const visible = keys.filter((k) => k.x + k.w > x0 && k.x < x0 + width);
  const whites = visible.filter((k) => !k.black);
  const blacks = visible.filter((k) => k.black);
  return (
    `<svg viewBox="0 0 ${width} ${h}" preserveAspectRatio="none" style="width:100%;height:100%;display:block">` +
    whites.map(rect).join('') + blacks.map(rect).join('') + whites.map(label).join('') +
    `</svg>`
  );
}

/** Mini map of the whole keyboard on top, a 2-octave strip around the marked keys below. */
export function renderKeyboard(el: HTMLElement, range: KeyboardRange, marks: Map<number, Mark>): void {
  const keys = keyboardLayout(range.low, range.high);
  const totalWhite = keys.filter((k) => !k.black).length;
  const markedKeys = keys.filter((k) => marks.has(k.midi));
  const focus = markedKeys.length ? markedKeys[0].x : 0;
  const stripW = Math.min(14, totalWhite);
  const x0 = Math.max(0, Math.min(totalWhite - stripW, focus - stripW / 2));
  el.innerHTML =
    `<div style="height:40px;margin-bottom:8px">${svgKeys(keys, 0, totalWhite, marks, false)}</div>` +
    `<div style="height:140px">${svgKeys(keys, x0, stripW, marks, true)}</div>`;
}

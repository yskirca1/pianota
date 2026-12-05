import type { KeyboardRange } from '../calibrate/range';
import { noteLabelTr } from '../core/notes';

export type ItemResult = {
  kind: 'single' | 'dual';
  detected: boolean;
  falseWrongs: number;
  octaveOff: boolean;
  ms: number;
  /** Real keys asked for. */
  target?: number[];
  /** Real key most often heard clearly during the item (pitch detector), null if none. */
  heard?: number | null;
};
export type Stat = {
  attempts: number;
  detected: number;
  falseWrongs: number;
  detectRate: number;
  falseWrongRate: number;
};
export type Summary = { single: Stat; dual: Stat; passSingle: boolean; passDual: boolean };

/** Calibration and diagnostic details for one run (all optional). */
export type RunInfo = {
  /** Heard lowest/highest key during calibration (MIDI). */
  heardLow?: number | null;
  heardHigh?: number | null;
  /** Keyboard size was chosen by hand (calibration failed). */
  manual?: boolean;
  /** Average input RMS over the analysed test frames. */
  avgRms?: number;
  /** Average press → green time on detected items (from the input-level jump). */
  avgLatencyMs?: number | null;
  /** Average analysis cost per frame on this device. */
  avgFrameMs?: number;
};

function stat(rs: ItemResult[]): Stat {
  const attempts = rs.length;
  const detected = rs.filter((r) => r.detected).length;
  const falseWrongs = rs.reduce((s, r) => s + r.falseWrongs, 0);
  if (attempts === 0) return { attempts: 0, detected: 0, falseWrongs: 0, detectRate: 0, falseWrongRate: 0 };
  return { attempts, detected, falseWrongs, detectRate: detected / attempts, falseWrongRate: falseWrongs / attempts };
}

export function summarize(results: ItemResult[]): Summary {
  const single = stat(results.filter((r) => r.kind === 'single'));
  const dual = stat(results.filter((r) => r.kind === 'dual'));
  return {
    single,
    dual,
    passSingle: single.attempts > 0 && single.detectRate >= 0.95 && single.falseWrongRate <= 0.01,
    passDual: dual.attempts > 0 && dual.detectRate >= 0.85,
  };
}

const pct = (x: number) => `%${Math.round(x * 100)}`;

export function summaryText(
  s: Summary,
  range: KeyboardRange,
  userAgent: string,
  results: ItemResult[] = [],
  info: RunInfo = {},
): string {
  const octaveOff = results.filter((r) => r.octaveOff).length;
  const avgMs = results.length ? Math.round(results.reduce((a, r) => a + r.ms, 0) / results.length) : 0;
  const verdict = (b: boolean) => (b ? 'GEÇTİ' : 'KALDI');
  const group = (label: string, st: Stat, pass: boolean) =>
    `${label}: ${st.detected}/${st.attempts} algılandı (${pct(st.detectRate)}), ` +
    `haksız yanlış ${st.falseWrongs} (${pct(st.falseWrongRate)}) -> ${verdict(pass)}`;
  let keyboard = `Klavye: ${range.keyCount} tuş, kaydırma: ${range.shift}`;
  if (info.heardLow != null && info.heardHigh != null) {
    keyboard += `, duyulan en pes: ${noteLabelTr(info.heardLow)}, en tiz: ${noteLabelTr(info.heardHigh)}`;
  } else if (info.manual) {
    keyboard += ', elle seçildi';
  }
  return [
    'Pianota mikrofon testi sonucu',
    keyboard,
    group('Tek el', s.single, s.passSingle),
    group('İki el', s.dual, s.passDual),
    `Oktav kayması: ${octaveOff}`,
    // Per item: ms to green (o = octave match, x = not detected); shows which notes misbehave.
    `Notalar (ms): ${results.map((r) => (r.detected ? `${r.ms}${r.octaveOff ? 'o' : ''}` : 'x')).join(' ')}`,
    ...(results.some((r) => r.target)
      ? [`Hedef>duyulan: ${results.map((r) => `${(r.target ?? []).map(noteLabelTr).join('+')}>${r.heard == null ? '-' : noteLabelTr(r.heard)}`).join(' ')}`]
      : []),
    `Ortalama süre: ${avgMs} ms`,
    ...(info.avgRms !== undefined ? [`Ortalama ses seviyesi (RMS): ${info.avgRms.toFixed(4)}`] : []),
    ...(info.avgLatencyMs != null ? [`Basıştan yeşile ortalama: ${info.avgLatencyMs} ms`] : []),
    ...(info.avgFrameMs !== undefined ? [`Analiz süresi (kare başına): ${info.avgFrameMs} ms`] : []),
    `Cihaz: ${userAgent}`,
  ].join('\n');
}

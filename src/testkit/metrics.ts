import type { KeyboardRange } from '../calibrate/range';

export type ItemResult = {
  kind: 'single' | 'dual';
  detected: boolean;
  falseWrongs: number;
  octaveOff: boolean;
  ms: number;
};
export type Stat = { attempts: number; detectRate: number; falseWrongRate: number };
export type Summary = { single: Stat; dual: Stat; passSingle: boolean; passDual: boolean };

function stat(rs: ItemResult[]): Stat {
  const attempts = rs.length;
  if (attempts === 0) return { attempts: 0, detectRate: 0, falseWrongRate: 0 };
  const detected = rs.filter((r) => r.detected).length;
  const fw = rs.reduce((s, r) => s + r.falseWrongs, 0);
  return { attempts, detectRate: detected / attempts, falseWrongRate: fw / attempts };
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
): string {
  const octaveOff = results.filter((r) => r.octaveOff).length;
  const avgMs = results.length ? Math.round(results.reduce((a, r) => a + r.ms, 0) / results.length) : 0;
  const verdict = (b: boolean) => (b ? 'GEÇTİ' : 'KALDI');
  return [
    'Pianota mikrofon testi sonucu',
    `Klavye: ${range.keyCount} tuş, kaydırma: ${range.shift}`,
    `Tek el: ${s.single.attempts} deneme, algılama ${pct(s.single.detectRate)}, haksız yanlış ${pct(s.single.falseWrongRate)} -> ${verdict(s.passSingle)}`,
    `Çift el: ${s.dual.attempts} deneme, algılama ${pct(s.dual.detectRate)}, haksız yanlış ${pct(s.dual.falseWrongRate)} -> ${verdict(s.passDual)}`,
    `Oktav kayması: ${octaveOff}`,
    `Ortalama süre: ${avgMs} ms`,
    `Cihaz: ${userAgent}`,
  ].join('\n');
}

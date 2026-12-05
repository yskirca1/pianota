# Pianota Faz 1 — Mikrofon Algılama Testi Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Telefonda açılan, orgu mikrofonla dinleyip beklenen notaların çalınıp çalınmadığını anlayan algılama motorunu ve bu motoru gerçek orgda ölçen Türkçe test ekranını kurmak.

**Architecture:** Vite + TypeScript ile çerçevesiz bir web uygulaması. Saf (DOM'suz) algılama modülleri `src/detect/` altında. Bunlar sentetik seslerle Vitest'te test edilir. Mikrofon ve analiz döngüsü `src/audio/`, ekranlar `src/ui/` altında. Algılama "ne çalındı?" diye değil, "beklenen notalar duyuluyor mu?" diye sorar: FFT tepe noktaları + alt harmonik eleği. "Yanlış" kararı yalnızca kararlı ve net bir başka perde duyulunca verilir (pitchy/McLeod).

**Tech Stack:** Vite (güncel), TypeScript (strict), Vitest, `pitchy` (perde tespiti), `fft.js` (FFT), `@vitejs/plugin-basic-ssl` (telefondan HTTPS ile mikrofon erişimi).

**Spec:** `docs/superpowers/specs/2026-12-05-pianota-design.md` (özellikle 7.3, 7.4, 8)

## Global Constraints

- Arayüz metinleri Türkçe.
- Mikrofon yalnızca HTTPS (ya da localhost) üzerinden çalışır. Dev sunucusu `--host` ile ağa açılır ve basic-ssl kullanır.
- Hedef tarayıcılar: iOS Safari 16.4+ ve Android Chrome (güncel). Arka uç yok, hesap yok.
- `getUserMedia` kısıtları: `echoCancellation: false`, `noiseSuppression: false`, `autoGainControl: false`.
- `AudioContext` yalnızca kullanıcı dokunuşuyla (Başla düğmesi) oluşturulur/`resume` edilir.
- Geçme ölçütleri (spec 8): tek el algılama ≥ %95 **ve** haksız "yanlış" ≤ %1. İki el algılama ≥ %85.
- İki elde nota penceresi: 1000 ms (spec 7.4).
- Doğru nota yanlış oktavda kabul edilir, `octaveOff` işaretlenir (spec 7.3).
- Standart klavye aralıkları (MIDI): 49 tuş = 36–84, 61 tuş = 36–96, 76 tuş = 28–103, 88 tuş = 21–108.
- Commit mesajları şu satırla biter: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`

## Review Focus

1. **Aynı nota art arda iki kez:** İlk basışın hâlâ çınlayan sesi, ikinci basış sayılmamalı. Nota bir kez kesilip yeniden başlamalı. → Task 4 testi `repeated note requires re-attack`.
2. **Önceki notanın kuyruğu:** Bir sonraki hedefe geçilince önceki notanın sönen sesi "yanlış" sayılmamalı. → Task 4 testi `previous note tail is never wrong`.
3. **Alt notanın harmonikleri:** Sol el C3 çalarken onun 3. harmoniği (G4), çalınmamış sağ el G4'ü "duyuldu" yaptırmamalı. → Task 2 testi `C3 harmonics do not fake G4`.
4. **Konuşma/gürültü:** Kayan perdeli ses ya da beyaz gürültü "yanlış" ürettirmemeli. → Task 4 testleri `noise never wrong`, `sliding pitch never wrong`.
5. **Mikrofon izni reddi / desteklenmeyen tarayıcı:** Uygulama donmamalı, Türkçe ve ne yapılacağını söyleyen bir mesaj göstermeli. → Task 7 testi `micErrorMessage`.

---

## Dosya Yapısı

```
package.json, tsconfig.json, vite.config.ts, index.html
src/
  core/notes.ts          MIDI ↔ frekans, Türkçe nota adları
  detect/spectrum.ts     Hann pencereli FFT → dB spektrum + gürültü tabanı
  detect/expected.ts     Beklenen notalar duyuluyor mu? (harmonik eleği)
  detect/dominant.ts     Baskın perde (pitchy)
  detect/judge.ts        Kare kare karar makinesi: waiting/correct/wrong
  calibrate/range.ts     En sol/en sağ tuştan klavye aralığı + oktav kayması
  ui/keyboardLayout.ts   Tuş geometrisi (saf)
  ui/keyboard.ts         Klavye çizimi (DOM)
  testkit/sequence.ts    Test dizisi üretimi
  testkit/metrics.ts     Sonuç özeti, geçme/kalma, kopyalanabilir metin
  audio/mic.ts           Mikrofon açma, hata mesajları
  audio/analyzer.ts      Mikrofon karesi → FrameAnalysis
  ui/screens.ts          Başla → Eşleştir → Test → Özet akışı
  main.ts
tests/
  helpers/synth.ts       Sentetik ton/gürültü üretici
  *.test.ts
```

---

### Task 1: Proje iskeleti ve nota yardımcıları

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts` (boş "Pianota" başlığı), `.gitignore`
- Create: `src/core/notes.ts`
- Test: `tests/notes.test.ts`

**Interfaces:**
- Produces: `midiToFreq(midi: number): number`, `freqToMidi(freq: number): number` (kesirli), `noteNameTr(midi: number): string` (`"Do"`, `"Do#"`, `"Re"`, … `"Si"`), `isBlackKey(midi: number): boolean`

- [ ] **Step 1:** `git init`. `npm create vite@latest . -- --template vanilla-ts`, ardından `npm i pitchy fft.js` ve `npm i -D vitest @vitejs/plugin-basic-ssl`. `vite.config.ts` basicSsl eklentisini kullanır. `package.json` scriptleri: `"test": "vitest run"`, `"dev": "vite --host"`. Şablonun örnek dosyalarını sil.
- [ ] **Step 2: Failing test yaz** (`tests/notes.test.ts`)

```ts
expect(midiToFreq(69)).toBeCloseTo(440, 5);
expect(midiToFreq(60)).toBeCloseTo(261.626, 2);
expect(freqToMidi(440)).toBeCloseTo(69, 5);
expect(freqToMidi(130.81)).toBeCloseTo(48, 1);
expect(noteNameTr(60)).toBe('Do');
expect(noteNameTr(61)).toBe('Do#');
expect(noteNameTr(71)).toBe('Si');
expect(isBlackKey(61)).toBe(true);
expect(isBlackKey(64)).toBe(false);
```

- [ ] **Step 3:** `npm test` → FAIL (modül yok).
- [ ] **Step 4:** `src/core/notes.ts` içinde fonksiyonları yaz (A4 = 440 Hz, eşit tamperaman).
- [ ] **Step 5:** `npm test` → PASS. `npm run build` → hatasız.
- [ ] **Step 6: Commit** — `git add -A && git commit -m "chore: Vite+TS iskeleti ve nota yardımcıları"`

---

### Task 2: Spektrum ve "beklenen notalar duyuluyor mu?"

**Files:**
- Create: `tests/helpers/synth.ts`, `src/detect/spectrum.ts`, `src/detect/expected.ts`
- Test: `tests/expected.test.ts`

**Interfaces:**
- Consumes: `midiToFreq`
- Produces:
  - `synthTone(midis: number[], opts?: { sampleRate?: number; length?: number; harmonics?: number[]; noiseDb?: number; seed?: number }): Float32Array`. Varsayılanlar: 48000 Hz, 8192 örnek, harmonik genlikleri `[1, 0.5, 0.33, 0.25]`, gürültü yok. Ton karışımı tepe genliği 0.5 olacak şekilde normalize edilir. `noiseDb` tonun RMS'ine göre beyaz gürültü seviyesidir (ör. `-20`). `midis` boşsa sadece gürültü üretir ve referans RMS 0.3 alınır (yani `noiseDb: 0` ≈ 0.3 RMS gürültü). Gürültü `seed` ile belirlenir (varsayılan 1).
  - `type Spectrum = { db: Float32Array; binHz: number; floorDb: number }`
  - `computeSpectrum(frame: Float32Array, sampleRate: number): Spectrum`. Çerçeve uzunluğu 2'nin kuvveti olmalı. `floorDb` = 50–5000 Hz arası binlerin medyan dB'si.
  - `type NotePresence = { midi: number; present: boolean; octaveMatch: boolean; scoreDb: number }`
  - `checkExpected(spec: Spectrum, expected: number[], extraCandidates?: number[]): { notes: NotePresence[]; allPresent: boolean }`. `allPresent`, her beklenen nota için `present || octaveMatch` ise true olur.

**Algoritma (testler bunu tek başına belirlemediği için yazılı):**
1. Aday kümesi = `expected ∪ expected±12 ∪ extraCandidates`, küçükten büyüğe sıralanır.
2. Bir adayın ham skoru: f0'ın ±40 cent'i içindeki en yüksek bin dB'si − `floorDb`.
3. **Elek:** Adaylar sırayla gezilir. Kabul edilmiş daha alçak bir notanın h. harmoniği (h = 2..6) bu adayın f0'ına ±40 cent içinde düşüyorsa, beklenen katkı = `alçakNotaTepeDb − 6·(h−1)` olur. Aday ancak kendi tepesi bu katkıyı ≥ 6 dB aşarsa kabul edilir.
4. Kabul eşiği: elekten sonra ham skor ≥ 15 dB, ve ±1 yarım ses komşusunun ham skorundan ≥ 3 dB yüksek olmalı (komşu da beklenen bir nota değilse).
5. `present` = notanın kendisi kabul edildi. `octaveMatch` = `!present` ve `midi±12` kabul edildi.

- [ ] **Step 1: Failing testler yaz** (`tests/expected.test.ts`)

```ts
const spec = (m: number[], o = {}) => computeSpectrum(synthTone(m, o), 48000);

test('single C4 present', () => {
  expect(checkExpected(spec([60]), [60]).allPresent).toBe(true);
});
test('neighbour key is not the expected key', () => {
  expect(checkExpected(spec([62]), [60]).allPresent).toBe(false);
});
test('dyad C3+E4 both present', () => {
  expect(checkExpected(spec([48, 64]), [48, 64]).allPresent).toBe(true);
});
test('only one of two dyad notes played', () => {
  const r = checkExpected(spec([48]), [48, 64]);
  expect(r.allPresent).toBe(false);
  expect(r.notes.find(n => n.midi === 48)!.present).toBe(true);
});
test('C3 harmonics do not fake G4', () => {
  const strong = { harmonics: [1, 0.8, 0.7, 0.6, 0.5, 0.4] };
  expect(checkExpected(spec([48], strong), [48, 67]).allPresent).toBe(false);
});
test('octave off is accepted as octaveMatch', () => {
  const n = checkExpected(spec([72]), [60]).notes[0];
  expect(n.present).toBe(false);
  expect(n.octaveMatch).toBe(true);
});
test('works with -20 dB noise', () => {
  expect(checkExpected(spec([60], { noiseDb: -20 }), [60]).allPresent).toBe(true);
});
test('silence/noise only is not present', () => {
  expect(checkExpected(spec([], { noiseDb: -20 }), [60]).allPresent).toBe(false);
});
test('low bass C2 detected', () => {
  expect(checkExpected(spec([36]), [36]).allPresent).toBe(true);
});
```

- [ ] **Step 2:** `npm test -- expected` → FAIL.
- [ ] **Step 3:** `synth.ts`, `spectrum.ts` (fft.js `realTransform`, Hann penceresi, `20·log10(|X|+1e-12)`) ve `expected.ts`'yi yaz.
- [ ] **Step 4:** `npm test -- expected` → PASS.
- [ ] **Step 5: Commit** — `feat: spektrum ve beklenen nota tespiti`

---

### Task 3: Baskın perde

**Files:**
- Create: `src/detect/dominant.ts`
- Test: `tests/dominant.test.ts`

**Interfaces:**
- Produces: `type DominantPitch = { midi: number; cents: number; clarity: number }` ve `dominantPitch(frame: Float32Array, sampleRate: number): DominantPitch | null`. Çerçevenin son 4096 örneğine `pitchy` `PitchDetector` uygulanır. RMS < 0.01 ise ya da frekans 27–4200 Hz dışındaysa `null` döner. `midi` = `Math.round(freqToMidi(f))`.

- [ ] **Step 1: Failing testler**

```ts
test('C4 → 60 with high clarity', () => {
  const p = dominantPitch(synthTone([60]), 48000)!;
  expect(p.midi).toBe(60);
  expect(p.clarity).toBeGreaterThan(0.9);
});
test('quiet signal → null', () => {
  const s = synthTone([60]).map(x => x * 0.001);
  expect(dominantPitch(s, 48000)).toBeNull();
});
test('white noise has low clarity or null', () => {
  const p = dominantPitch(synthTone([], { noiseDb: 0 }), 48000);
  expect(p === null || p.clarity < 0.9).toBe(true);
});
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: baskın perde tespiti`

---

### Task 4: Karar makinesi (NoteJudge)

**Files:**
- Create: `src/detect/judge.ts`
- Test: `tests/judge.test.ts`

**Interfaces:**
- Consumes: `NotePresence`, `DominantPitch`
- Produces:

```ts
export type FrameAnalysis = {
  timeMs: number;
  rms: number;
  presence: NotePresence[];      // hedef + önceki notalar için checkExpected sonucu
  dominant: DominantPitch | null;
};
export type Verdict = 'waiting' | 'correct' | 'wrong';
export type JudgeResult = { verdict: Verdict; octaveOff: boolean };
export class NoteJudge {
  constructor(opts?: Partial<{ presentFrames: number; absentFrames: number;
    wrongFrames: number; chordWindowMs: number; wrongClarity: number }>);
  setTarget(expected: number[], previous: number[]): void;
  push(frame: FrameAnalysis): JudgeResult;
}
```

Varsayılanlar: `presentFrames 3`, `absentFrames 2`, `wrongFrames 6`, `chordWindowMs 1000`, `wrongClarity 0.9`. Kareler ~50 ms aralıklı.

**Kurallar:**
- Bir hedef nota "vuruldu" sayılır: `presentFrames` ardışık karede `present || octaveMatch` olursa. Vuruş zamanı kaydedilir.
- Nota `previous` içinde de varsa (art arda aynı nota), önce `absentFrames` ardışık karede duyulmaması gerekir, sonra vuruş sayılır.
- Bütün hedefler, ilk vuruştan sonraki `chordWindowMs` içinde vurulursa `correct` olur. Pencere dolar ve hepsi vurulmamışsa vuruşlar sıfırlanır.
- `octaveOff` = vuruşlardan biri `octaveMatch` ile geldiyse.
- `wrong` yalnızca şu durumda verilir: `dominant` art arda `wrongFrames` karede aynı `midi` ile, `clarity ≥ wrongClarity` olarak gelmiş; o midi hiçbir hedefin oktav eşdeğeri değil (`(m - t) % 12 !== 0`); ve `previous` içinde ya da onun oktav eşdeğeri değil. `wrong`dan sonra makine aynı hedefi beklemeye devam eder. Aynı yanlış perde kesilmeden tekrar `wrong` üretmez.
- `correct` döndükten sonra `setTarget` çağrılana kadar `correct` döner.

- [ ] **Step 1: Failing testler.** Testler `FrameAnalysis` dizilerini elle kurar. Bunun için yardımcı `frame(t, { present?: number[]; octave?: number[]; dom?: [midi, clarity] })` yazılır.

```ts
test('stable presence → correct', ...)               // 3 kare 60 present → 3. karede correct
test('2 frames is not enough', ...)                  // 2 kare → waiting
test('dyad within 1000 ms → correct', ...)           // 48 t=0..100, 64 t=500..600 → correct
test('dyad 1500 ms apart → waiting', ...)            // ilk vuruş penceresi doldu
test('octave match → correct with octaveOff', ...)
test('repeated note requires re-attack', ...)        // setTarget([60],[60]); 60 hep present → waiting;
                                                     // 2 kare yok, sonra 3 kare var → correct
test('wrong after 6 stable clear frames', ...)       // dom [62,0.95] ×6 → wrong
test('brief glitch is not wrong', ...)               // dom [62,0.95] ×3, sonra null → waiting
test('previous note tail is never wrong', ...)       // setTarget([64],[60]); dom [60,0.98] ×20 → hiçbiri wrong değil
test('octave of target is never wrong', ...)         // hedef 60, dom [72,0.95] ×10 → wrong yok
test('noise never wrong', ...)                       // dom her karede rastgele midi, clarity 0.95 → wrong yok
test('sliding pitch never wrong', ...)               // dom midi 55→70, her kare +1 → wrong yok
```

- [ ] **Step 2:** FAIL. **Step 3:** `judge.ts`'yi yaz. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: nota karar makinesi`

---

### Task 5: Klavye eşleştirme ve klavye çizimi

**Files:**
- Create: `src/calibrate/range.ts`, `src/ui/keyboardLayout.ts`, `src/ui/keyboard.ts`
- Test: `tests/range.test.ts`, `tests/keyboardLayout.test.ts`

**Interfaces:**
- Produces:
  - `type KeyboardRange = { low: number; high: number; keyCount: 49 | 61 | 76 | 88; shift: number }` (`low/high` = orgun gerçek tuşları, `shift` = duyulan − gerçek, 12'nin katı)
  - `rangeFromCalibration(heardLow: number, heardHigh: number): KeyboardRange | { error: 'unknown-span' | 'reversed' }`. Açıklık (`heardHigh − heardLow`) standart açıklıklardan biri (48, 60, 75, 87) olmalı, ±1 tolerans. `shift` = `heardLow − standartLow`, en yakın 12'nin katına yuvarlanır.
  - `type KeyRect = { midi: number; black: boolean; x: number; w: number }` (beyaz tuş genişliği = 1 birim)
  - `keyboardLayout(low: number, high: number): KeyRect[]`
  - `renderKeyboard(el: HTMLElement, range: KeyboardRange, marks: Map<number, 'target' | 'correct' | 'wrong'>): void`. Üstte tüm klavyenin küçük haritası, altta işaretli tuşların çevresini gösteren büyük 2 oktavlık şerit. Her Do tuşunda "Do" etiketi.

- [ ] **Step 1: Failing testler**

```ts
expect(rangeFromCalibration(36, 96)).toEqual({ low: 36, high: 96, keyCount: 61, shift: 0 });
expect(rangeFromCalibration(48, 108)).toEqual({ low: 36, high: 96, keyCount: 61, shift: 12 });
expect(rangeFromCalibration(36, 84)).toMatchObject({ keyCount: 49 });
expect(rangeFromCalibration(28, 103)).toMatchObject({ keyCount: 76 });
expect(rangeFromCalibration(36, 90)).toEqual({ error: 'unknown-span' });
expect(rangeFromCalibration(96, 36)).toEqual({ error: 'reversed' });

const keys = keyboardLayout(36, 96);
expect(keys).toHaveLength(61);
expect(keys.filter(k => !k.black)).toHaveLength(36);
expect(keys.find(k => k.midi === 37)!.black).toBe(true);
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz (`renderKeyboard` saf `keyboardLayout`'u kullanır, birim testi yok). **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: klavye eşleştirme ve çizimi`

---

### Task 6: Test dizisi ve sonuç özeti

**Files:**
- Create: `src/testkit/sequence.ts`, `src/testkit/metrics.ts`
- Test: `tests/testkit.test.ts`

**Interfaces:**
- Consumes: `KeyboardRange`
- Produces:
  - `type TestItem = { kind: 'single' | 'dual'; notes: number[] }` (`notes` = orgun gerçek tuşları)
  - `buildTestSequence(range: KeyboardRange, seed: number): TestItem[]`. 20 `single` (60–84 arası, art arda en az 2 aynı nota çifti içerir) + 10 `dual` (sol 48–59 + sağ 60–72). Hepsi `range` içinde. Aynı seed aynı diziyi verir.
  - `type ItemResult = { kind: 'single' | 'dual'; detected: boolean; falseWrongs: number; octaveOff: boolean; ms: number }`
  - `summarize(results: ItemResult[]): Summary`. `Summary = { single: Stat; dual: Stat; passSingle: boolean; passDual: boolean }`, `Stat = { attempts: number; detectRate: number; falseWrongRate: number }`. `falseWrongRate = toplam falseWrongs / attempts`.
  - `summaryText(s: Summary, range: KeyboardRange, userAgent: string): string`. Kullanıcının bana yapıştıracağı çok satırlı Türkçe özet.

- [ ] **Step 1: Failing testler**

```ts
const r = { low: 36, high: 96, keyCount: 61, shift: 0 } as const;
const seq = buildTestSequence(r, 1);
expect(seq.filter(i => i.kind === 'single')).toHaveLength(20);
expect(seq.filter(i => i.kind === 'dual')).toHaveLength(10);
expect(seq.flatMap(i => i.notes).every(n => n >= 36 && n <= 96)).toBe(true);
expect(buildTestSequence(r, 1)).toEqual(seq);
expect(seq.some((it, i) => i > 0 && it.kind === 'single'
  && seq[i - 1].kind === 'single' && seq[i - 1].notes[0] === it.notes[0])).toBe(true);

const ok = (kind, n, det, fw = 0) => Array.from({ length: n }, (_, i) =>
  ({ kind, detected: i < det, falseWrongs: i < fw ? 1 : 0, octaveOff: false, ms: 800 }));
let s = summarize([...ok('single', 20, 19), ...ok('dual', 10, 9)]);
expect(s.single.detectRate).toBe(0.95);
expect(s.passSingle).toBe(true);
expect(s.passDual).toBe(true);
s = summarize([...ok('single', 20, 20, 1), ...ok('dual', 10, 8)]);
expect(s.single.falseWrongRate).toBe(0.05);
expect(s.passSingle).toBe(false);   // haksız "yanlış" > %1
expect(s.passDual).toBe(false);     // %80 < %85
expect(summaryText(s, r, 'UA')).toContain('Tek el');
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz (seed'li basit PRNG, ör. mulberry32). **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: test dizisi ve sonuç özeti`

---

### Task 7: Mikrofon ve analiz döngüsü

**Files:**
- Create: `src/audio/mic.ts`, `src/audio/analyzer.ts`
- Test: `tests/audio.test.ts`

**Interfaces:**
- Consumes: `computeSpectrum`, `checkExpected`, `dominantPitch`, `FrameAnalysis`
- Produces:
  - `MIC_CONSTRAINTS: MediaStreamConstraints` (bkz. Global Constraints)
  - `startMic(): Promise<{ ctx: AudioContext; analyser: AnalyserNode; stop(): void }>`. `fftSize = 8192`, `smoothingTimeConstant = 0`. `ctx.resume()` çağrılır.
  - `micErrorMessage(err: unknown): string`. `NotAllowedError` → "Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verip sayfayı yenile." `NotFoundError` → "Mikrofon bulunamadı." `navigator.mediaDevices` yoksa (HTTP) → "Mikrofon için sayfa https:// ile açılmalı." Diğer durumlarda "Mikrofon açılamadı: <mesaj>".
  - `analyzeFrame(samples: Float32Array, sampleRate: number, timeMs: number, notes: number[]): FrameAnalysis`. `dominantPitch` sonucunu `checkExpected`'e `extraCandidates` olarak verir. `notes` = hedef ∪ önceki, `shift` uygulanmış duyulan perdeler.
  - `startLoop(analyser: AnalyserNode, getNotes: () => number[], onFrame: (f: FrameAnalysis) => void): () => void`. Yaklaşık 50 ms'de bir `getFloatTimeDomainData` → `analyzeFrame`. Durdurma fonksiyonu döner.

- [ ] **Step 1: Failing testler**

```ts
expect(MIC_CONSTRAINTS.audio).toMatchObject({
  echoCancellation: false, noiseSuppression: false, autoGainControl: false });
expect(micErrorMessage(new DOMException('x', 'NotAllowedError'))).toMatch(/izni/);
expect(micErrorMessage(new DOMException('x', 'NotFoundError'))).toMatch(/bulunamadı/);
const f = analyzeFrame(synthTone([60]), 48000, 0, [60]);
expect(f.presence.find(p => p.midi === 60)!.present).toBe(true);
expect(f.dominant!.midi).toBe(60);
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat: mikrofon ve analiz döngüsü`

---

### Task 8: Test ekranları ve telefonda deneme

**Files:**
- Create: `src/ui/screens.ts`, `src/ui/style.css`
- Modify: `src/main.ts`, `index.html` (`lang="tr"`, viewport meta, ana ekrana eklenebilir `manifest.webmanifest`)

**Interfaces:**
- Consumes: Task 2–7'deki her şey.
- Produces: Tarayıcıda çalışan akış.

**Akış ve metinler:**
1. **Başla:** "Pianota mikrofon testi". Açıklama: "Telefonu orgun nota sehpasına koy. Orgda otomatik ritim ve eşlik kapalı olsun." Düğme: **Başla**. Dokununca `startMic()` çağrılır ve Wake Lock istenir (destek yoksa sessizce geçilir). Hata olursa `micErrorMessage` gösterilir, akış durur.
2. **Eşleştir:** "Orgun **en soldaki** tuşuna bas ve bırak." Duyulan nota canlı gösterilir. Aynı `dominant.midi` 6 karede clarity ≥ 0.9 ile duyulunca kaydedilir. Ardından en sağdaki tuş istenir. `rangeFromCalibration` hata verirse: "Tuşlar tam algılanamadı, tekrar deneyelim." Başarılıysa "61 tuşlu org bulundu" gibi bir mesaj ve **Devam**.
3. **Test:** `TestItem.notes` orgun gerçek tuşlarıdır. Algılamaya (`getNotes`, `judge.setTarget`) giden her nota `+ range.shift` ile duyulan perdeye çevrilir. Klavyede ise gerçek tuş işaretlenir. Sıradaki öğe klavyede `target` ile işaretlenir. Üstte "Tek el: işaretli tuşa bas" ya da "İki el: iki işaretli tuşa birlikte bas" yazar. `NoteJudge` `correct` döndürünce tuş yeşil yanar, 600 ms sonra sonraki öğeye geçilir. `wrong` gelince kırmızı "Yanlış" görünür ve `falseWrongs++`. "Gerçekten yanlış bastım" düğmesi bunu geri alır. Düğme: "Bastım ama duymadı" (öğeyi `detected: false` ile geçer). 15 sn içinde doğru gelmezse öğe otomatik olarak `detected: false` geçer. Sayfa arka plana giderse (`visibilitychange`) döngü durur, geri gelince "Devam" düğmesi çıkar.
4. **Özet:** `summarize` sonuçları, büyük ✓/✗ ile "Tek el: GEÇTİ/KALDI", "İki el: GEÇTİ/KALDI". `summaryText` metni ve **Sonucu kopyala** düğmesi (`navigator.clipboard.writeText`, olmazsa metin seçilebilir kutuda kalır). **Tekrar test et** düğmesi.

- [ ] **Step 1:** Ekranları yaz. `npm test` → hepsi PASS. `npm run build` → hatasız.
- [ ] **Step 2: Masaüstünde duman testi.** `npm run dev`. `https://localhost:5173` adresini aç, mikrofon iznini ver. Bilgisayardan bir piyano sesi (ör. telefondaki herhangi bir piyano uygulaması) çal. Eşleştir adımının bir notayı yakaladığını gör.
- [ ] **Step 3: Commit** — `feat: mikrofon test ekranları`
- [ ] **Step 4: Telefonda deneme (kullanıcıyla).** `npm run dev` çıktısındaki `https://192.168.x.x:5173` adresi, bilgisayarla aynı Wi-Fi'deki telefonda açılır. Kendinden imzalı sertifika uyarısı "Yine de devam et / Ayrıntılar → Siteyi ziyaret et" ile geçilir. Ev halkı testi orgda yapar ve "Sonucu kopyala" metnini geri gönderir. **Kapı:** Tek el ölçütü geçilemezse Faz 2'ye geçilmez, spec 7.4 kullanıcıyla yeniden ele alınır. İki el geçilemezse Faz 2'de iki el "deneysel" etiketlenir.

---

## Sonraki fazlar (bu planın dışında)

Faz 1 sonuçları geldikten sonra ayrı planlar yazılacak:
- **Faz 2:** Şarkı veri formatı, akan nota ekranı, bekleme/ritim modları, el seçimi, filtreler, ilerleme kaydı.
- **Faz 3:** 50 şarkının kısa versiyonları (5 kategori) ve "dinle" özelliği.

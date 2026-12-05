# Pianota Faz 2 — Şarkılı Uygulama Uygulama Planı

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mikrofon testinin üstüne asıl uygulamayı kurmak: kategorili şarkı listesi, yukarıdan akan notalar, bekleme ve ritimle çal modları, sağ el / sol el / iki el seçimi, "dinle" ve telefonda saklanan ilerleme. Sistemi göstermek için telifsiz 3 örnek şarkı.

**Architecture:** Mevcut Vite + TypeScript (çerçevesiz) uygulamaya eklenir. Şarkılar koddan ayrı JSON dosyalarında, okunabilir bir nota yazımıyla durur (`src/songs/data/*.json`). Saf modüller (yazım çözücü, adım üretici, pratik oturumu, ilerleme) DOM'suz ve Vitest ile test edilir. Algılama Faz 1'deki `NoteJudge` + `analyzeFrame` zinciridir. Ayarları tek bir fabrikaya taşınır ve test ekranıyla paylaşılır. Ekranlar mevcut org paneli tasarımını (`orgPanel`, `renderKeyboard`) kullanır. Akan notalar `<canvas>` üzerine, klavye şeridiyle aynı yatay geometriyle çizilir.

**Tech Stack:** Vite, TypeScript (strict), Vitest, Web Audio (dinle), mevcut `pitchy` / `fft.js`.

**Spec:** `docs/superpowers/specs/2026-12-05-pianota-design.md` (7.1, 7.2, 7.3, 7.5, 7.6). Faz 1 planı: `docs/superpowers/plans/2026-12-05-pianota-faz1-mikrofon-testi.md`.

## Global Constraints

- Arayüz metinleri Türkçe. Nota adları ekranda `noteLabelTr` (ör. "Do4").
- Hedef tarayıcılar: iOS Safari 16.4+, Android Chrome. Arka uç yok, hesap yok. İlerleme yalnızca `localStorage`.
- Şarkılar 49 tuşluk aralığa sığar: tüm notalar MIDI **36–84** (spec 7.3).
- Sol el ilk sürümde akorsuz: her adımda en fazla **1** sol el notası (spec 7.2).
- Bekleme modu varsayılandır. Doğru notalar çalınana kadar şarkı bekler (spec 7.1).
- Algılama ayarları test ekranıyla birebir aynı: `presentFrames 3`, `absentFrames 4`, `wrongFrames 12`, `onsetRiseDb 12`, `levelRiseDb 4`, `pitchDecides true`, analiz aralığı **25 ms** (`HOP_MS`).
- Doğru nota yanlış oktavda kabul edilir. Ekranda "Bir oktav yukarı/aşağı çaldın" ipucu gösterilir (spec 7.3).
- Renkler: sağ el `#2f6fd6` (mavi), sol el `#e07a1f` (turuncu), doğru `#2a9a55`, yanlış `#d43a3a`. Diğer tüm renkler `src/ui/style.css` değişkenlerinden.
- Şarkı dosyaları koddan ayrı ve kolayca çıkarılabilir (spec 5, telif). Bu fazdaki 3 örnek telifsiz klasik eserlerdir.
- Commit mesajları şu satırla biter: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. `git` komutu Xcode lisansı yüzünden çalışmıyorsa `/Library/Developer/CommandLineTools/usr/bin/git` kullanılır.

## Review Focus

1. **Aynı nota art arda (bekleme modu):** Ode to Joy "Mi Mi Fa Sol" ile başlar. İkinci Mi, tuşa yeniden basılmadan onaylanmamalı. → Task 4 testi `wait mode passes previous step notes for re-attack`.
2. **Ritim modunda kaçan adım:** Kullanıcı bir notayı kaçırırsa şarkı takılmadan sonraki adıma geçmeli, kaçan adım "kaçtı" sayılmalı. → Task 4 testi `rhythm mode marks a step missed after its window`.
3. **Sayfa arka plana gider (telefon kilitlenir):** Ritim modunda zaman donmalı, dönünce kaldığı yerden "Devam" ile sürmeli. Kaçan adım yağmuru olmamalı. → Task 4 testi `pause freezes the rhythm clock`.
4. **Kalibrasyon yok / eski:** İlk açılışta ya da kayıtlı aralık bozuksa, şarkıya başlamadan klavye eşleştirmesi istenmeli. Uygulama çökmemeli. → Task 6 testi `loadCalibration rejects malformed data`.
5. **İki el adımında tek el çalınır:** İki el modunda, aynı anda başlayan sağ+sol notalar tek bir adım olmalı ve ikisi de gerekmeli. Tek el modunda diğer elin notaları adım üretmemeli. → Task 3 testleri.

---

## Dosya Yapısı

```
src/songs/notation.ts     Nota yazımı ("E4/1 D#5/0.5 r/1") → NoteEvent[]
src/songs/types.ts        Song, Category, Hands tipleri ve Türkçe etiketler
src/songs/library.ts      JSON şarkıları yükler, doğrular, filtreler
src/songs/data/*.json     Şarkı dosyaları (bu fazda 3 örnek)
src/practice/steps.ts     Şarkı + el seçimi → Step[] (aynı anda çalınacak notalar)
src/practice/session.ts   Bekleme/ritim oturumu: saat, ilerleme, sonuç, yıldız
src/practice/progress.ts  localStorage ilerleme kaydı
src/app/calibrationStore.ts  Klavye aralığını kaydet/yükle
src/detect/judgeConfig.ts createJudge(range) — test ve pratik için ortak ayarlar
src/audio/listen.ts       "Dinle": adımları Web Audio ile çalar
src/ui/noteLanes.ts       Akan nota geometrisi (saf) + canvas çizimi
src/ui/keyboard.ts        (değişir) el renkleri ve sabit şerit penceresi
src/ui/calibration.ts     screens.ts'teki eşleştirme ekranları buraya taşınır (callback'li)
src/ui/home.ts            Şarkı listesi, kategori sekmeleri, el filtresi
src/ui/songScreen.ts      Şarkı ayrıntısı: el / mod seçimi, Dinle, Başla
src/ui/practiceScreen.ts  Pratik ekranı (akan notalar + klavye + panel)
src/ui/resultScreen.ts    Sonuç: yıldız, doğruluk, tekrar / listeye dön
src/ui/screens.ts         (değişir) uygulama girişi ve yönlendirme
```

---

### Task 1: Nota yazımı ve şarkı tipleri

**Files:**
- Create: `src/songs/types.ts`, `src/songs/notation.ts`
- Test: `tests/notation.test.ts`

**Interfaces:**
- Produces:
  - `type Category = 'meme' | 'anime' | 'dizi-film' | 'klasik' | 'turk'`
  - `const CATEGORY_LABELS: Record<Category, string>` = `{ meme: 'Meme & Reels', anime: 'Anime', 'dizi-film': 'Dizi & Film', klasik: 'Klasik', turk: 'Herkesin bildiği' }`
  - `type Hand = 'right' | 'left'`, `type Hands = 'right' | 'left' | 'both'`, `const HANDS_LABELS: Record<Hands, string>` = `{ right: 'Sağ el', left: 'Sol el', both: 'İki el' }`
  - `type Song = { id: string; title: string; composer?: string; category: Category; bpm: number; right: string; left?: string }`
  - `type NoteEvent = { beat: number; beats: number; midi: number }` (dinlenme olay üretmez ama zamanı ilerletir)
  - `noteToMidi(name: string): number`. `"C4"` = 60, `"A4"` = 69, `"D#5"` = 75, `"Bb3"` = 58. Geçersiz addan `Error` fırlatır.
  - `parseHand(text: string): NoteEvent[]`. Boşlukla ayrılmış `<ad>/<vuruş>` belirteçleri. `r/<vuruş>` dinlenmedir. Vuruş pozitif ondalık sayıdır. Geçersiz belirteç, sıra numarası mesajda olacak şekilde `Error` fırlatır.

- [ ] **Step 1: Failing test yaz**

```ts
expect(noteToMidi('C4')).toBe(60);
expect(noteToMidi('A4')).toBe(69);
expect(noteToMidi('D#5')).toBe(75);
expect(noteToMidi('Bb3')).toBe(58);
expect(() => noteToMidi('H4')).toThrow();
expect(parseHand('E4/1 r/0.5 D#5/0.5 C4/2')).toEqual([
  { beat: 0, beats: 1, midi: 64 },
  { beat: 1.5, beats: 0.5, midi: 75 },
  { beat: 2, beats: 2, midi: 60 },
]);
expect(parseHand('  ')).toEqual([]);
expect(() => parseHand('C4/1 X/1')).toThrow(/2/);
expect(() => parseHand('C4/0')).toThrow();
```

- [ ] **Step 2:** `npx vitest run tests/notation.test.ts` → FAIL.
- [ ] **Step 3:** Tipleri ve çözücüyü yaz.
- [ ] **Step 4:** PASS. `npm test` ve `npm run build` temiz.
- [ ] **Step 5: Commit** — `feat(songs): nota yazımı ve şarkı tipleri`

---

### Task 2: Şarkı kütüphanesi ve 3 örnek şarkı

**Files:**
- Create: `src/songs/library.ts`, `src/songs/data/neseye-ovgu.json`, `src/songs/data/twinkle.json`, `src/songs/data/fur-elise.json`
- Test: `tests/library.test.ts`

**Interfaces:**
- Consumes: Task 1 tipleri, `parseHand`
- Produces:
  - `loadSongs(): Song[]`. `import.meta.glob('./data/*.json', { eager: true })` ile yükler, başlığa göre (`localeCompare(…, 'tr')`) sıralar.
  - `validateSong(s: Song): string[]` (boş = geçerli). Kurallar: id dosya adıyla eşleşir (`[a-z0-9-]+`), bpm 40–200, her iki el de çözülebilir, tüm notalar 36–84 arası, `left` varsa toplam vuruşu `right` ile aynı.
  - `hasHands(s: Song, h: Hands): boolean`. `right` her zaman, `left` ve `both` yalnızca `left` varsa.
  - `filterSongs(songs: Song[], f: { category?: Category; hands?: 'one' | 'two' }): Song[]`. `'two'` = sol eli olanlar, `'one'` = hepsi (her şarkı tek elle de çalınabilir).

**Şarkı içerikleri (birebir kullan):**

`neseye-ovgu.json` — `{ "id": "neseye-ovgu", "title": "Neşeye Övgü", "composer": "Beethoven", "category": "klasik", "bpm": 100, ... }`
- right: `E4/1 E4/1 F4/1 G4/1 G4/1 F4/1 E4/1 D4/1 C4/1 C4/1 D4/1 E4/1 E4/1.5 D4/0.5 D4/2 E4/1 E4/1 F4/1 G4/1 G4/1 F4/1 E4/1 D4/1 C4/1 C4/1 D4/1 E4/1 D4/1.5 C4/0.5 C4/2`
- left: `C3/4 G2/4 C3/4 G2/4 C3/4 G2/4 C3/4 G2/2 C3/2`

`twinkle.json` — `{ "id": "twinkle", "title": "Twinkle Twinkle Little Star", "composer": "Geleneksel", "category": "klasik", "bpm": 100, ... }` (yalnızca sağ el)
- right: `C4/1 C4/1 G4/1 G4/1 A4/1 A4/1 G4/2 F4/1 F4/1 E4/1 E4/1 D4/1 D4/1 C4/2 G4/1 G4/1 F4/1 F4/1 E4/1 E4/1 D4/2 G4/1 G4/1 F4/1 F4/1 E4/1 E4/1 D4/2 C4/1 C4/1 G4/1 G4/1 A4/1 A4/1 G4/2 F4/1 F4/1 E4/1 E4/1 D4/1 D4/1 C4/2`

`fur-elise.json` — `{ "id": "fur-elise", "title": "Für Elise", "composer": "Beethoven", "category": "klasik", "bpm": 72, ... }`
- right: `E5/0.5 D#5/0.5 E5/0.5 D#5/0.5 E5/0.5 B4/0.5 D5/0.5 C5/0.5 A4/1.5 C4/0.5 E4/0.5 A4/0.5 B4/1.5 E4/0.5 G#4/0.5 B4/0.5 C5/1.5 E4/0.5 E5/0.5 D#5/0.5 E5/0.5 D#5/0.5 E5/0.5 B4/0.5 D5/0.5 C5/0.5 A4/1.5 C4/0.5 E4/0.5 A4/0.5 B4/1.5 E4/0.5 C5/0.5 B4/0.5 A4/2`
- left: `r/4 A2/3 E2/3 A2/2 r/4 A2/3 E2/3 A2/2`

- [ ] **Step 1: Failing test**

```ts
const songs = loadSongs();
expect(songs.map((s) => s.id).sort()).toEqual(['fur-elise', 'neseye-ovgu', 'twinkle']);
for (const s of songs) expect(validateSong(s)).toEqual([]);
expect(validateSong({ ...songs[0], right: 'C1/1' })[0]).toMatch(/36/);
expect(validateSong({ id: 'x', title: 'x', category: 'klasik', bpm: 100, right: 'C4/4', left: 'C3/2' })[0]).toMatch(/vuruş/);
const twinkle = songs.find((s) => s.id === 'twinkle')!;
expect(hasHands(twinkle, 'both')).toBe(false);
expect(filterSongs(songs, { hands: 'two' }).map((s) => s.id).sort()).toEqual(['fur-elise', 'neseye-ovgu']);
expect(filterSongs(songs, { category: 'anime' })).toEqual([]);
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz. `validateSong` hata mesajları Türkçe. **Step 4:** PASS, build temiz.
- [ ] **Step 5: Commit** — `feat(songs): kütüphane ve üç örnek şarkı`

---

### Task 3: Adım üretici

**Files:**
- Create: `src/practice/steps.ts`
- Test: `tests/steps.test.ts`

**Interfaces:**
- Consumes: `Song`, `Hands`, `Hand`, `parseHand`
- Produces:
  - `type StepNote = { midi: number; hand: Hand; beats: number }`
  - `type Step = { beat: number; notes: StepNote[] }` (aynı vuruşta başlayan notalar tek adım, `notes` midi'ye göre artan)
  - `buildSteps(song: Song, hands: Hands): Step[]` (vuruşa göre artan, aynı vuruşta aynı midi iki kez olmaz)
  - `songBeats(song: Song): number` (sağ elin toplam vuruşu, dinlenmeler dahil)

- [ ] **Step 1: Failing test**

```ts
const song = { id: 't', title: 't', category: 'klasik', bpm: 100, right: 'E4/1 D4/1 C4/2', left: 'C3/2 G2/2' } as const;
expect(buildSteps(song, 'right')).toEqual([
  { beat: 0, notes: [{ midi: 64, hand: 'right', beats: 1 }] },
  { beat: 1, notes: [{ midi: 62, hand: 'right', beats: 1 }] },
  { beat: 2, notes: [{ midi: 60, hand: 'right', beats: 2 }] },
]);
expect(buildSteps(song, 'left').map((s) => s.notes.map((n) => n.midi))).toEqual([[48], [43]]);
const both = buildSteps(song, 'both');
expect(both.map((s) => [s.beat, s.notes.map((n) => `${n.hand}:${n.midi}`)])).toEqual([
  [0, ['left:48', 'right:64']],
  [1, ['right:62']],
  [2, ['left:43', 'right:60']],
]);
expect(songBeats(song)).toBe(4);
// Für Elise both: no step has more than one left-hand note
const fe = loadSongs().find((s) => s.id === 'fur-elise')!;
expect(buildSteps(fe, 'both').every((s) => s.notes.filter((n) => n.hand === 'left').length <= 1)).toBe(true);
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat(practice): şarkıdan adım üretimi`

---

### Task 4: Pratik oturumu (bekleme ve ritim)

**Files:**
- Create: `src/practice/session.ts`
- Test: `tests/session.test.ts`

**Interfaces:**
- Consumes: `Step`
- Produces:

```ts
export type Mode = 'wait' | 'rhythm';
export type StepState = 'pending' | 'active' | 'hit' | 'missed';
export type SessionView = {
  index: number;            // active step index (steps.length when finished)
  beat: number;             // playhead position in beats (for falling notes)
  states: StepState[];
  finished: boolean;
};
export type SessionResult = { total: number; hit: number; firstTry: number; accuracy: number; stars: 0 | 1 | 2 | 3 };
export class PracticeSession {
  constructor(steps: Step[], mode: Mode, bpm: number, startMs: number);
  /** Notes the judge must hear now (MIDI, real keys) and the previous step's notes (re-attack). */
  target(): { notes: number[]; previous: number[] } | null;
  /** The judge said "correct" for the current target. */
  onCorrect(nowMs: number): void;
  /** The judge said "wrong" (wait mode: costs the step its first-try credit). */
  onWrong(): void;
  tick(nowMs: number): SessionView;
  pause(nowMs: number): void;
  resume(nowMs: number): void;
  result(): SessionResult;
}
```

**Kurallar:**
- **Bekleme:** Aktif adım doğru çalınana kadar kalır. `beat` aktif adımın vuruşunda durur. Doğru gelince aktif adımın `beat`'ine kadar 250 ms'de yumuşakça ilerler (çizim için). `firstTry` = hiç `onWrong` almadan vurulan adım sayısı. `accuracy = firstTry / total`.
- **Ritim:** `beat = (now − start − duraklama süreleri) / (60000 / bpm)` ve bir adım öncesi için 2 vuruşluk giriş: `beat` −2'den başlar. Adım `i`'nin penceresi `[stepMs − 200, stepMs + 400]`. Pencere içinde `onCorrect` → `hit`. Pencere bitince vurulmadıysa `missed`, sonraki adım `active` olur. `accuracy = hit / total`.
- **Yıldız:** accuracy ≥ 0.95 → 3, ≥ 0.80 → 2, ≥ 0.60 → 1, değilse 0.
- `target().previous` = bir önceki adımın notaları (ilk adımda `[]`).
- `pause` / `resume` ritim saatini dondurur. Bekleme modunda etkisizdir.

- [ ] **Step 1: Failing testler**

```ts
const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 60, right: 'E4/1 E4/1 G4/1 C4/1' }, 'right');
test('wait mode advances only on correct', ...);                 // target()[notes]=[64]; tick → index 0; onCorrect → index 1
test('wait mode passes previous step notes for re-attack', ...); // after first correct: target() = { notes: [64], previous: [64] }
test('wait mode first-try scoring and stars', ...);              // onWrong on step 2 only → firstTry 3/4 = 0.75 → stars 1
test('rhythm mode hits inside the window', ...);                 // bpm 60, start 0: step0 at beat 0 = 2000 ms (2-beat lead-in); onCorrect(2100) → hit
test('rhythm mode marks a step missed after its window', ...);   // tick(2401) without correct → states[0] 'missed', index 1
test('rhythm mode ignores correct before the window', ...);      // onCorrect(1700) → still active
test('pause freezes the rhythm clock', ...);                     // pause(1000), resume(6000), tick(6000).beat equals tick(1000).beat
test('finished after the last step', ...);                       // result().total 4, view.finished true, target() null
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz. **Step 4:** PASS.
- [ ] **Step 5: Commit** — `feat(practice): bekleme ve ritim oturumu`

---

### Task 5: İlerleme kaydı

**Files:**
- Create: `src/practice/progress.ts`, `tests/helpers/memoryStorage.ts` (`memoryStorage(): Pick<Storage, 'getItem' | 'setItem'>`, `Map` tabanlı. Task 6 da kullanır.)
- Test: `tests/progress.test.ts`

**Interfaces:**
- Produces:
  - `type Best = { stars: 0 | 1 | 2 | 3; accuracy: number }`
  - `class ProgressStore { constructor(storage: Pick<Storage, 'getItem' | 'setItem'>); get(songId: string, hands: Hands, mode: Mode): Best | null; record(songId, hands, mode, r: SessionResult): { best: Best; improved: boolean }; bestStars(songId: string): 0 | 1 | 2 | 3 }`
  - Anahtar: `pianota.progress.v1`, değer JSON `{ [songId]: { [`${hands}-${mode}`]: Best } }`. Bozuk JSON → boş kabul edilir, hata fırlatmaz.

- [ ] **Step 1: Failing test** (bellek içi `Map` tabanlı sahte storage)

```ts
const store = new ProgressStore(memoryStorage());
expect(store.get('twinkle', 'right', 'wait')).toBeNull();
expect(store.record('twinkle', 'right', 'wait', { total: 10, hit: 10, firstTry: 8, accuracy: 0.8, stars: 2 }).improved).toBe(true);
expect(store.record('twinkle', 'right', 'wait', { total: 10, hit: 10, firstTry: 7, accuracy: 0.7, stars: 1 }).improved).toBe(false);
expect(store.get('twinkle', 'right', 'wait')).toEqual({ stars: 2, accuracy: 0.8 });
expect(store.bestStars('twinkle')).toBe(2);
const broken = memoryStorage(); broken.setItem('pianota.progress.v1', '{oops');
expect(new ProgressStore(broken).bestStars('twinkle')).toBe(0);
```

- [ ] **Step 2–4:** FAIL → yaz → PASS.
- [ ] **Step 5: Commit** — `feat(practice): ilerleme kaydı`

---

### Task 6: Kalibrasyon kaydı, ortak hakem ayarları, eşleştirme ekranının taşınması

**Files:**
- Create: `src/app/calibrationStore.ts`, `src/detect/judgeConfig.ts`, `src/ui/calibration.ts`
- Modify: `src/ui/screens.ts` (eşleştirme fonksiyonları `calibration.ts`'e taşınır), `src/ui/testScreen.ts` (hakemi `createJudge` ile kurar)
- Test: `tests/calibrationStore.test.ts`, `tests/judgeConfig.test.ts`

**Interfaces:**
- Consumes: `KeyboardRange`, `NoteJudge`, `MicHandle`
- Produces:
  - `type Calibration = { range: KeyboardRange; heardLow: number | null; heardHigh: number | null; manual: boolean }` (`screens.ts`'teki tip buraya taşınır ve dışa açılır)
  - `saveCalibration(storage, c: Calibration): void`, `loadCalibration(storage): Calibration | null`. Anahtar `pianota.calibration.v1`. `keyCount` 49/61/76/88 değil, `low > high` ya da `shift % 12 !== 0` ise `null`.
  - `HOP_MS = 25` ve `createJudge(range: KeyboardRange): NoteJudge` (Global Constraints'teki ayarlar ve `heardRange`)
  - `runCalibration(root: HTMLElement, mic: MicHandle, onDone: (c: Calibration) => void): void`. Mevcut eşleştirme akışı (en sol/en sağ, tekrar dene, elle seçim) aynen. Sonunda `onDone` çağrılır.
- `testScreen.ts` kendi `NoteJudge` ayarları yerine `createJudge(range)` ve `HOP_MS` kullanır. Davranış değişmez.

- [ ] **Step 1: Failing testler**

```ts
const s = memoryStorage();
const c = { range: { low: 36, high: 96, keyCount: 61, shift: 0 }, heardLow: 36, heardHigh: 96, manual: false };
saveCalibration(s, c);
expect(loadCalibration(s)).toEqual(c);
test('loadCalibration rejects malformed data', () => {
  for (const bad of ['{', '{"range":{"low":96,"high":36,"keyCount":61,"shift":0}}', '{"range":{"low":36,"high":96,"keyCount":60,"shift":0}}'])
    { const st = memoryStorage(); st.setItem('pianota.calibration.v1', bad); expect(loadCalibration(st)).toBeNull(); }
});
const j = createJudge({ low: 36, high: 96, keyCount: 61, shift: 0 });
j.setTarget([60], []);
const quiet = { rms: 0.003, presence: [], dominant: null };
for (let i = 0; i < 8; i++) j.push({ ...quiet, timeMs: i * 25 });
const press = (t: number) => j.push({ timeMs: t, rms: 0.03, presence: [], dominant: { midi: 60, cents: 0, clarity: 0.97 } }).verdict;
expect([press(200), press(225), press(250)]).toEqual(['waiting', 'waiting', 'correct']); // pitchDecides + levelRiseDb + presentFrames 3
expect(HOP_MS).toBe(25);
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz, taşı. **Step 4:** `npm test` (eski testler dahil) PASS, build temiz.
- [ ] **Step 5: Commit** — `refactor: kalibrasyon kaydı ve ortak hakem ayarları`

---

### Task 7: Akan notalar ve el renkli klavye

**Files:**
- Create: `src/ui/noteLanes.ts`
- Modify: `src/ui/keyboard.ts`, `src/ui/keyboardLayout.ts`
- Test: `tests/noteLanes.test.ts`, `tests/keyboardLayout.test.ts` (ekleme)

**Interfaces:**
- Consumes: `keyboardLayout`, `stripStart`, `Step`, `KeyboardRange`
- Produces:
  - `songWindow(keys: KeyRect[], steps: Step[], stripW = 14): number`. Şarkının tüm notaları 14 beyaz tuşa sığıyorsa sabit pencere başlangıcı (`stripStart`'ı tüm notalarla çağırır). Sığmıyorsa `NaN` (çizim o an aktif adıma göre `stripStart` kullanır).
  - `type Bar = { midi: number; hand: Hand; x: number; w: number; y: number; h: number; state: StepState }`
  - `layoutBars(steps: Step[], states: StepState[], keys: KeyRect[], x0: number, stripW: number, beat: number, viewBeats: number, height: number): Bar[]`. Çizim alanı yüksekliği `height`. Alt kenar = şu anki `beat`. Üst kenar = `beat + viewBeats`. Notanın başlangıcı alt kenara değdiğinde çalınır. `x`, `w` klavye şeridiyle aynı birimde, `0..1` oranına çevrilmiş (`(key.x − x0) / stripW`). Görünür alan dışındaki barlar dönmez.
  - `drawBars(canvas: HTMLCanvasElement, bars: Bar[]): void`. Renk sağ el / sol el, `hit` yeşil, `missed` soluk gri. Köşe yarıçapı 4 px, `devicePixelRatio` ölçekli.
  - `renderKeyboard(el, range, marks, windowStart?)`. `Mark` türüne `'right' | 'left'` eklenir, renkler Global Constraints'ten. `Mark` dışa açılır (`testScreen.ts` kopyası kaldırılır). `windowStart` verilirse şerit sabit kalır.

- [ ] **Step 1: Failing testler**

```ts
const keys = keyboardLayout(36, 96);
const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 60, right: 'C4/1 E4/1' }, 'right');
const x0 = songWindow(keys, steps);
expect(Number.isNaN(x0)).toBe(false);
const bars = layoutBars(steps, ['active', 'pending'], keys, x0, 14, 0, 4, 400);
expect(bars).toHaveLength(2);
expect(bars[0].y + bars[0].h).toBeCloseTo(400); // first note's start touches the bottom edge
expect(bars[1].y + bars[1].h).toBeCloseTo(300); // one beat later = a quarter of 4 beats higher
expect(bars[0].h).toBeCloseTo(100);
expect(bars[0].x).toBeCloseTo((keys.find((k) => k.midi === 60)!.x - x0) / 14);
expect(layoutBars(steps, ['hit', 'hit'], keys, x0, 14, 10, 4, 400)).toEqual([]); // scrolled past
const wide = buildSteps({ id: 'w', title: 'w', category: 'klasik', bpm: 60, right: 'C2/1 C6/1' }, 'right');
expect(Number.isNaN(songWindow(keys, wide))).toBe(true);
```

- [ ] **Step 2:** FAIL. **Step 3:** Yaz. **Step 4:** PASS, build temiz.
- [ ] **Step 5: Commit** — `feat(ui): akan notalar ve el renkli klavye`

---

### Task 8: Dinle

**Files:**
- Create: `src/audio/listen.ts`
- Test: `tests/listen.test.ts`

**Interfaces:**
- Consumes: `Step`, `midiToFreq`
- Produces:
  - `type Tone = { at: number; dur: number; freq: number }` (saniye)
  - `scheduleTones(steps: Step[], bpm: number): Tone[]`. Her nota için `at = step.beat × 60/bpm`, `dur = note.beats × 60/bpm × 0.9`.
  - `playSteps(steps: Step[], bpm: number, onEnd: () => void): () => void`. Kendi `AudioContext`'ini kullanıcı dokunuşunda açar. Üçgen dalga, 10 ms atak, `dur` sonunda 80 ms sönüm, kazanç 0.2 / aynı anda çalan nota sayısı. Dönen fonksiyon çalmayı durdurur ve bağlamı kapatır. Mikrofon bağlamından bağımsızdır.

- [ ] **Step 1: Failing test**

```ts
const steps = buildSteps({ id: 't', title: 't', category: 'klasik', bpm: 120, right: 'A4/1 r/1 A4/2', left: 'A2/4' }, 'both');
const tones = scheduleTones(steps, 120);
expect(tones).toHaveLength(3);
expect(tones.map((t) => t.at)).toEqual([0, 0, 1]);
expect(tones.find((t) => t.freq === 110)!.dur).toBeCloseTo(1.8);
expect(tones.filter((t) => Math.abs(t.freq - 440) < 1e-9)[1].dur).toBeCloseTo(0.9);
```

- [ ] **Step 2–4:** FAIL → yaz → PASS.
- [ ] **Step 5: Commit** — `feat(audio): şarkıyı dinle`

---

### Task 9: Ekranlar ve akış

**Files:**
- Create: `src/ui/home.ts`, `src/ui/songScreen.ts`, `src/ui/practiceScreen.ts`, `src/ui/resultScreen.ts`
- Modify: `src/ui/screens.ts` (giriş ve yönlendirme), `src/ui/style.css`

**Interfaces:**
- Consumes: Task 1–8'deki her şey, `startMic`, `micErrorMessage`, `startLoop`, `runTest`, `orgPanel`, `h`, `show`
- Produces: `startApp(root)` yeni ana ekranla açılır.

**Akış ve metinler:**
1. **Ana ekran (`home.ts`):** Başlık "Pianota". Kategori sekmeleri: "Tümü" + `CATEGORY_LABELS` (şarkısı olmayan kategoriler gizlenir). El filtresi: "Tek el" / "İki el". Her şarkı satırında başlık, besteci, en iyi yıldız (★☆☆ biçiminde, `bestStars`) ve "İki el" rozeti (sol eli varsa). Altta küçük bağlantılar: "Klavyeyi yeniden tanıt", "Mikrofon testi". Liste boşsa: "Bu kategoride henüz şarkı yok."
2. **Şarkı ekranı (`songScreen.ts`):** LCD panelde başlık ve besteci. El seçimi (`HANDS_LABELS`, olmayan seçenekler gizli, varsayılan "Sağ el"). Mod seçimi: "Bekleme" (varsayılan) / "Ritimle çal". Her seçimin altında o kombinasyonun en iyi sonucu. Düğmeler: **Dinle** (çalarken metin "Durdur") ve **Başla**.
3. **Başla:** Mikrofon yoksa `startMic()` ilk await olarak çağrılır (iOS dokunuş kuralı). Hata `micErrorMessage` ile gösterilir. Kayıtlı kalibrasyon yoksa `runCalibration`, ardından `saveCalibration`, sonra pratik. Mikrofon tutamağı uygulama boyunca tek tutulur.
4. **Pratik ekranı (`practiceScreen.ts`):**
   - Üstte LCD: şarkı adı, adım "12 / 31", durum ("Doğru!", "Yanlış", oktav ipucu "Bir oktav yukarı çaldın" / "aşağı").
   - Ortada canvas (yükseklik 45vh): `layoutBars` + `drawBars`, `viewBeats` 4. `requestAnimationFrame` ile çizilir.
   - Altta klavye: aktif adımın notaları el renkleriyle (`right` / `left` Mark), `songWindow` sabit penceresi.
   - Algılama: `startLoop(mic.analyser, () => heardTarget, onFrame, HOP_MS)`. `heardTarget` = `session.target().notes` + `range.shift`. Her yeni aktif adımda `judge.setTarget(notes+shift, previous+shift)`. `correct` → `session.onCorrect(now)`, `wrong` → `session.onWrong()` + "Yanlış".
   - Ritim modunda her `tick` sonrası aktif adım değiştiyse hakem hedefi güncellenir.
   - Sayfa gizlenince ritim `pause`, döngü durur, LCD'de "Devam" düğmesi çıkar.
   - "Bitir" düğmesi listeye döner (kaydetmeden).
   - Bitince `ProgressStore.record`, sonra sonuç ekranı.
5. **Sonuç ekranı (`resultScreen.ts`):** LCD'de büyük yıldızlar (★★☆), "Doğruluk %87", rekor ise "Yeni rekor!". Düğmeler: **Tekrar çal**, **Şarkı listesi**.
6. Mikrofon testi ekranı (`runTest`) "Mikrofon testi" bağlantısından açılır ve bitince ana ekrana dönüş düğmesi sunar.

- [ ] **Step 1:** Ekranları yaz. `npm test` → hepsi PASS. `npm run build` → hatasız.
- [ ] **Step 2: Tarayıcıda duman testi (mobil görünüm, 375×812).** HTTP yerel önizlemede ana ekran → şarkı ekranı → Dinle düğmesine bakılır. Pratik ekranı sahte mikrofonla açılıp (testScreen duman testindeki gibi) akan notalar ve klavyenin hizası ekran görüntüsüyle kontrol edilir.
- [ ] **Step 3: Commit** — `feat(ui): şarkı listesi, pratik ve sonuç ekranları`
- [ ] **Step 4: Telefonda deneme (kullanıcıyla).** `main`'e gönderilince https://pianota.vercel.app otomatik güncellenir. Kullanıcı Neşeye Övgü'yü bekleme modunda sağ elle ve iki elle, Für Elise'yi ritim modunda dener ve geri bildirim verir.

---

## Sonraki faz (bu planın dışında)

- **Faz 3:** 50 şarkının kısa halleri (5 kategori). Her şarkı `validateSong`'dan geçer ve kullanıcı "Dinle" ile kulakla kontrol eder. Telifli şarkıların herkese açık repoda nasıl tutulacağı o fazın başında kullanıcıyla karara bağlanır.

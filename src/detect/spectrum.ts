import FFT from 'fft.js';

export type Spectrum = {
  /** Magnitude in dB for bins 0..N/2. */
  db: Float32Array;
  /** Width of one bin in Hz. */
  binHz: number;
  /** Median dB of the bins between 50 and 5000 Hz. */
  floorDb: number;
};

const FLOOR_LO_HZ = 50;
const FLOOR_HI_HZ = 5000;

const fftCache = new Map<number, FFT>();
const windowCache = new Map<number, Float32Array>();

function hann(n: number): Float32Array {
  let w = windowCache.get(n);
  if (!w) {
    w = new Float32Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    windowCache.set(n, w);
  }
  return w;
}

/** Hann-windowed magnitude spectrum in dB. Frame length must be a power of two. */
export function computeSpectrum(frame: Float32Array, sampleRate: number): Spectrum {
  const n = frame.length;
  if (n < 2 || (n & (n - 1)) !== 0) {
    throw new Error(`computeSpectrum: frame length ${n} is not a power of two`);
  }
  let fft = fftCache.get(n);
  if (!fft) {
    fft = new FFT(n);
    fftCache.set(n, fft);
  }

  const w = hann(n);
  const input = new Array<number>(n);
  for (let i = 0; i < n; i++) input[i] = frame[i] * w[i];
  const out = fft.createComplexArray() as number[];
  fft.realTransform(out, input);

  const half = n / 2;
  const db = new Float32Array(half + 1);
  for (let k = 0; k <= half; k++) {
    const re = out[2 * k];
    const im = out[2 * k + 1];
    db[k] = 20 * Math.log10(Math.hypot(re, im) + 1e-12);
  }

  const binHz = sampleRate / n;
  const lo = Math.max(0, Math.ceil(FLOOR_LO_HZ / binHz));
  const hi = Math.min(half, Math.floor(FLOOR_HI_HZ / binHz));
  const band = Array.from(db.subarray(lo, hi + 1)).sort((a, b) => a - b);
  const mid = band.length >> 1;
  const floorDb =
    band.length === 0 ? -240 : band.length % 2 ? band[mid] : (band[mid - 1] + band[mid]) / 2;

  return { db, binHz, floorDb };
}

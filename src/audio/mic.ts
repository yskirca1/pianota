export const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  },
};

const NO_MEDIA_DEVICES = 'MediaDevicesUnavailable';

export type MicHandle = { ctx: AudioContext; analyser: AnalyserNode; stream: MediaStream; stop(): void };

/** A handle that can't be revived (closed context or an ended mic track) must be replaced. */
export function micIsDead(m: MicHandle): boolean {
  return m.ctx.state === 'closed' || m.stream.getAudioTracks().some((t) => t.readyState === 'ended');
}

export async function startMic(): Promise<MicHandle> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error(NO_MEDIA_DEVICES);
  const stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
  try {
    const Ctor: typeof AudioContext =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    await ctx.resume();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0;
    source.connect(analyser);
    return {
      ctx,
      analyser,
      stream,
      stop() {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
      },
    };
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    throw err;
  }
}

export function micErrorMessage(err: unknown): string {
  const name = (err as { name?: string } | null)?.name;
  const message = err instanceof Error ? err.message : String(err);
  if (name === 'NotAllowedError')
    return 'Mikrofon izni verilmedi. Tarayıcı ayarlarından bu siteye mikrofon izni verip sayfayı yenile.';
  if (name === 'NotFoundError') return 'Mikrofon bulunamadı.';
  if (name === 'NotReadableError')
    return 'Mikrofon başka bir uygulama tarafından kullanılıyor. Diğer uygulamaları kapatıp tekrar dene.';
  if (message === NO_MEDIA_DEVICES) return 'Mikrofon için sayfa https:// ile açılmalı.';
  return `Mikrofon açılamadı: ${message}`;
}

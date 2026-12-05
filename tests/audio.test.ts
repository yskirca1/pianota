import { test, expect } from 'vitest';
import { synthTone } from './helpers/synth';
import { MIC_CONSTRAINTS, micErrorMessage } from '../src/audio/mic';
import { analyzeFrame } from '../src/audio/analyzer';

test('MIC_CONSTRAINTS disables voice processing', () => {
  expect(MIC_CONSTRAINTS.audio).toMatchObject({
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  });
});

test('micErrorMessage maps errors to Turkish messages', () => {
  expect(micErrorMessage(new DOMException('x', 'NotAllowedError'))).toMatch(/izni/);
  expect(micErrorMessage(new DOMException('x', 'NotFoundError'))).toMatch(/bulunamadı/);
  expect(micErrorMessage(new DOMException('x', 'NotReadableError'))).toBe(
    'Mikrofon başka bir uygulama tarafından kullanılıyor. Diğer uygulamaları kapatıp tekrar dene.',
  );
  expect(micErrorMessage(new Error('MediaDevicesUnavailable'))).toMatch(/https/);
  expect(micErrorMessage(new Error('boom'))).toBe('Mikrofon açılamadı: boom');
});

test('analyzeFrame detects a played note', () => {
  const f = analyzeFrame(synthTone([60]), 48000, 5, [60]);
  expect(f.timeMs).toBe(5);
  expect(f.rms).toBeGreaterThan(0);
  expect(f.presence.find((p) => p.midi === 60)!.present).toBe(true);
  expect(f.dominant!.midi).toBe(60);
});

test('analyzeFrame with no notes yields empty presence', () => {
  expect(analyzeFrame(synthTone([60]), 48000, 0, []).presence).toEqual([]);
});

test('analyzeFrame drops internal extra candidates from presence', () => {
  const f = analyzeFrame(synthTone([64]), 48000, 0, [60]);
  expect(f.presence.map((p) => p.midi)).toEqual([60]);
});

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AudioSignal } from '../contracts';
import { computeSpectrum, computeStft } from '../dsp';
import {
  computeStats,
  decodeWav,
  encodeWav,
  normalizePeak,
  preprocessForAsr,
  removeDc,
  resample,
  toMono,
  validateRecording,
  waveformEnvelope,
} from './index';

// DSP checks use synthetic signals only. The one real file below is a licensed
// recitation clip, used only to check WAV decoding and preprocessing.
const REAL_WAV = join(__dirname, '..', '..', '..', '..', 'eval-data', 'tadabur', 'tadabur_078030_r106.wav');
const hasRealWav = existsSync(REAL_WAV);

function sine(freq: number, fs: number, n: number, amp = 1): Float32Array {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * freq * i) / fs);
  return x;
}

function signalOf(channels: Float32Array[], sampleRate: number): AudioSignal {
  return { channels, sampleRate, encoding: 'float32 (test)', bitDepth: null, source: 'file' };
}

function peakFreq(x: Float32Array, fs: number) {
  const s = computeSpectrum(x, fs, { length: Math.min(x.length, 8192), fftSize: 8192 });
  return { freqHz: s.peaks[0].freqHz, resolutionHz: s.resolutionHz };
}

function rmsOf(x: Float32Array, from = 0, to = x.length): number {
  let s = 0;
  for (let i = from; i < to; i++) s += x[i] * x[i];
  return Math.sqrt(s / (to - from));
}

describe('WAV', () => {
  it('encode → decode round trip within 1/32768', () => {
    const x = sine(440, 16000, 1600, 0.8);
    const sig = decodeWav(encodeWav(x, 16000));
    expect(sig.sampleRate).toBe(16000);
    expect(sig.channels.length).toBe(1);
    expect(sig.bitDepth).toBe(16);
    expect(sig.channels[0].length).toBe(x.length);
    let maxErr = 0;
    for (let i = 0; i < x.length; i++) maxErr = Math.max(maxErr, Math.abs(x[i] - sig.channels[0][i]));
    expect(maxErr).toBeLessThanOrEqual(1 / 32768);
  });

  it('decodes 24-bit stereo PCM, float32 EXTENSIBLE, and skips unknown chunks', () => {
    // Hand-built 24-bit stereo file with a LIST chunk before data.
    const frames = [
      [0.5, -0.5],
      [-1, 0.25],
    ];
    const fmt = new Uint8Array(24);
    const dv = new DataView(fmt.buffer);
    fmt.set([0x66, 0x6d, 0x74, 0x20]);
    dv.setUint32(4, 16, true);
    dv.setUint16(8, 1, true);
    dv.setUint16(10, 2, true);
    dv.setUint32(12, 8000, true);
    dv.setUint32(16, 8000 * 6, true);
    dv.setUint16(20, 6, true);
    dv.setUint16(22, 24, true);
    const list = new Uint8Array([0x4c, 0x49, 0x53, 0x54, 3, 0, 0, 0, 1, 2, 3, 0]); // odd size + pad
    const data = new Uint8Array(8 + frames.length * 6);
    const dd = new DataView(data.buffer);
    data.set([0x64, 0x61, 0x74, 0x61]);
    dd.setUint32(4, frames.length * 6, true);
    let p = 8;
    for (const f of frames) {
      for (const v of f) {
        let s = Math.round(v * 8388608);
        if (s > 8388607) s = 8388607;
        if (s < 0) s += 0x1000000;
        data[p++] = s & 0xff;
        data[p++] = (s >> 8) & 0xff;
        data[p++] = (s >> 16) & 0xff;
      }
    }
    const body = [new Uint8Array([0x57, 0x41, 0x56, 0x45]), fmt, list, data];
    const total = body.reduce((a, b) => a + b.length, 0);
    const file = new Uint8Array(8 + total);
    file.set([0x52, 0x49, 0x46, 0x46]);
    new DataView(file.buffer).setUint32(4, total, true);
    let o = 8;
    for (const b of body) {
      file.set(b, o);
      o += b.length;
    }
    const sig = decodeWav(file);
    expect(sig.channels.length).toBe(2);
    expect(sig.sampleRate).toBe(8000);
    expect(sig.bitDepth).toBe(24);
    expect(sig.channels[0][0]).toBeCloseTo(0.5, 6);
    expect(sig.channels[1][0]).toBeCloseTo(-0.5, 6);
    expect(sig.channels[0][1]).toBeCloseTo(-1, 6);
    expect(sig.channels[1][1]).toBeCloseTo(0.25, 6);

    // Same idea with WAVE_FORMAT_EXTENSIBLE + float32 sub-format, mono.
    const ext = new Uint8Array(12 + 48 + 8 + 8);
    const ev = new DataView(ext.buffer);
    ext.set([0x52, 0x49, 0x46, 0x46]);
    ev.setUint32(4, ext.length - 8, true);
    ext.set([0x57, 0x41, 0x56, 0x45], 8);
    ext.set([0x66, 0x6d, 0x74, 0x20], 12);
    ev.setUint32(16, 40, true);
    ev.setUint16(20, 0xfffe, true);
    ev.setUint16(22, 1, true);
    ev.setUint32(24, 44100, true);
    ev.setUint32(28, 44100 * 4, true);
    ev.setUint16(32, 4, true);
    ev.setUint16(34, 32, true);
    ev.setUint16(36, 22, true); // cbSize
    ev.setUint16(44, 3, true); // SubFormat GUID starts with 0x0003 = IEEE float
    ext.set([0x64, 0x61, 0x74, 0x61], 60);
    ev.setUint32(64, 8, true);
    ev.setFloat32(68, 0.125, true);
    ev.setFloat32(72, -0.75, true);
    const fsig = decodeWav(ext);
    expect(fsig.encoding).toBe('pcm_f32le');
    expect(fsig.sampleRate).toBe(44100);
    expect(Array.from(fsig.channels[0])).toEqual([0.125, -0.75]);
  });

  it('invalid bytes throw invalid_wav', () => {
    expect(() => decodeWav(new Uint8Array([1, 2, 3]))).toThrow(/invalid_wav/);
    expect(() => decodeWav(new TextEncoder().encode('this is not a wav file at all'))).toThrow(/invalid_wav/);
    const noData = encodeWav(new Float32Array(4), 16000).slice(0, 36); // header without data chunk
    expect(() => decodeWav(noData)).toThrow(/invalid_wav/);
  });

  it.skipIf(!hasRealWav)('decodes the real 48 kHz stereo 16-bit clip', () => {
    const bytes = new Uint8Array(readFileSync(REAL_WAV));
    const sig = decodeWav(bytes);
    expect(sig.sampleRate).toBe(48000);
    expect(sig.channels.length).toBe(2);
    expect(sig.bitDepth).toBe(16);
    // Length check against the data chunk size read independently from the header.
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let off = 12;
    let dataSize = -1;
    while (off + 8 <= bytes.length) {
      const id = String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
      const size = dv.getUint32(off + 4, true);
      if (id === 'data') {
        dataSize = size;
        break;
      }
      off += 8 + size + (size % 2);
    }
    expect(sig.channels[0].length).toBe(dataSize / 4);
    expect(sig.channels[1].length).toBe(dataSize / 4);
  });
});

describe('toMono / removeDc / normalizePeak / waveformEnvelope', () => {
  it('stereo → mono averages the channels', () => {
    const l = Float32Array.from([1, 0.5, -1]);
    const r = Float32Array.from([0, 0.5, 1]);
    expect(Array.from(toMono(signalOf([l, r], 16000)))).toEqual([0.5, 0.5, 0]);
  });

  it('removeDc removes the mean', () => {
    const x = sine(100, 16000, 16000, 0.5).map((v) => v + 0.2);
    const y = removeDc(x);
    let mean = 0;
    for (const v of y) mean += v;
    expect(Math.abs(mean / y.length)).toBeLessThan(1e-6);
  });

  it('normalizePeak scales to the target peak', () => {
    const { samples, gain } = normalizePeak(Float32Array.from([0.1, -0.25, 0.2]), 1);
    expect(gain).toBeCloseTo(4, 6);
    expect(samples[1]).toBeCloseTo(-1, 6);
  });

  it('waveformEnvelope keeps min and max per bucket', () => {
    const x = Float32Array.from([0, 1, -1, 0, 0.5, -0.5, 0, 0]);
    const env = waveformEnvelope(x, 2);
    expect(Array.from(env.max)).toEqual([1, 0.5]);
    expect(Array.from(env.min)).toEqual([-1, -0.5]);
  });
});

describe('resample', () => {
  it('16k → 16k is the identity', () => {
    const x = sine(440, 16000, 1000);
    expect(Array.from(resample(x, 16000, 16000))).toEqual(Array.from(x));
  });

  it('1 kHz sine 48k → 16k keeps its frequency and duration', () => {
    const N = 48000;
    const y = resample(sine(1000, 48000, N, 0.5), 48000, 16000);
    expect(Math.abs(y.length - Math.round((N * 16000) / 48000))).toBeLessThanOrEqual(1);
    const p = peakFreq(y.subarray(1000), 16000);
    expect(Math.abs(p.freqHz - 1000)).toBeLessThanOrEqual(p.resolutionHz);
    // Pass-band amplitude preserved (away from the edges).
    expect(rmsOf(y, 1000, y.length - 1000)).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });

  it('1 kHz sine 44.1k → 16k keeps its frequency', () => {
    const N = 44100;
    const y = resample(sine(1000, 44100, N, 0.5), 44100, 16000);
    expect(Math.abs(y.length - Math.round((N * 16000) / 44100))).toBeLessThanOrEqual(1);
    const p = peakFreq(y.subarray(1000), 16000);
    expect(Math.abs(p.freqHz - 1000)).toBeLessThanOrEqual(p.resolutionHz);
    expect(rmsOf(y, 1000, y.length - 1000)).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });

  it('anti-aliasing: a 10 kHz tone at 48 kHz is attenuated by > 40 dB at 16 kHz', () => {
    const N = 48000;
    const x = sine(10000, 48000, N, 0.5);
    const y = resample(x, 48000, 16000);
    // Without the low-pass, 10 kHz would alias to 16 − 10 = 6 kHz at full level.
    const attenuationDb = 20 * Math.log10(rmsOf(x) / rmsOf(y, 500, y.length - 500));
    console.log(`[resample] 10 kHz tone 48k→16k attenuation: ${attenuationDb.toFixed(1)} dB`);
    expect(attenuationDb).toBeGreaterThan(40);
  });

  it('upsampling 16k → 48k keeps a 1 kHz tone', () => {
    const y = resample(sine(1000, 16000, 16000, 0.5), 16000, 48000);
    expect(y.length).toBe(48000);
    const p = peakFreq(y.subarray(3000), 48000);
    expect(Math.abs(p.freqHz - 1000)).toBeLessThanOrEqual(p.resolutionHz);
  });

  it('handles 20 s of 48 kHz audio in well under 2 s', () => {
    const x = sine(440, 48000, 20 * 48000, 0.5);
    const t0 = performance.now();
    const y = resample(x, 48000, 16000);
    const ms = performance.now() - t0;
    console.log(`[perf] resample 20 s 48k→16k: ${ms.toFixed(1)} ms`);
    expect(y.length).toBe(20 * 16000);
    expect(ms).toBeLessThan(2000);
  });
});

describe('computeStats / validateRecording', () => {
  const fs = 16000;
  it('empty array', () => {
    const s = computeStats(new Float32Array(0), fs);
    expect(s.numSamples).toBe(0);
    expect(s.durationS).toBe(0);
    expect(s.peak).toBe(0);
    expect(s.peakDbfs).toBe(-Infinity);
    expect(s.snrDbEstimate).toBeNull();
    const v = validateRecording(new Float32Array(0), fs);
    expect(v.ok).toBe(false);
    expect(v.issues.map((i) => i.code)).toEqual(['empty']);
  });

  it('pure digital silence is silent', () => {
    const x = new Float32Array(2 * fs);
    const s = computeStats(x, fs);
    expect(s.silenceRatio).toBe(1);
    expect(s.silenceRegions).toEqual([{ startS: 0, endS: 2 }]);
    expect(s.rmsDbfs).toBe(-Infinity);
    expect(s.snrDbEstimate).toBeNull();
    const v = validateRecording(x, fs);
    expect(v.ok).toBe(false);
    expect(v.issues.map((i) => i.code)).toEqual(['silent']);
  });

  it('peak and RMS of a known sine (RMS = A/√2)', () => {
    const A = 0.5;
    const s = computeStats(sine(1000, fs, fs, A), fs);
    expect(s.peak).toBeCloseTo(A, 3);
    expect(s.rms).toBeCloseTo(A / Math.SQRT2, 4);
    expect(s.peakDbfs).toBeCloseTo(20 * Math.log10(A), 2);
    expect(s.rmsDbfs).toBeCloseTo(20 * Math.log10(A / Math.SQRT2), 2);
    expect(s.clippedSamples).toBe(0);
    expect(s.durationS).toBe(1);
    expect(s.silenceRegions).toEqual([]);
    expect(validateRecording(sine(1000, fs, fs, A), fs)).toEqual({ ok: true, issues: [] });
  });

  it('a clipped sine raises a clipping warning and counts clipped samples', () => {
    const x = sine(440, fs, fs, 2).map((v) => Math.max(-1, Math.min(1, v)));
    let expected = 0;
    for (const v of x) if (Math.abs(v) >= 0.999) expected++;
    const s = computeStats(x, fs);
    expect(s.clippedSamples).toBe(expected);
    expect(s.clippedSamples).toBeGreaterThan(0);
    expect(s.clippingRatio).toBeCloseTo(expected / x.length, 10);
    const v = validateRecording(x, fs);
    expect(v.ok).toBe(true);
    expect(v.issues).toHaveLength(1);
    expect(v.issues[0]).toMatchObject({ code: 'clipping', severity: 'warning' });
  });

  it('a 0.3 s clip is too_short', () => {
    const v = validateRecording(sine(440, fs, Math.round(0.3 * fs), 0.5), fs);
    expect(v.ok).toBe(false);
    expect(v.issues.map((i) => i.code)).toContain('too_short');
  });

  it('a 61 s clip is too_long (warning)', () => {
    const v = validateRecording(sine(440, 8000, 61 * 8000, 0.5), 8000);
    expect(v.issues.map((i) => i.code)).toEqual(['too_long']);
    expect(v.ok).toBe(true);
  });

  it('silence regions, noise floor and SNR estimates on tone + gap', () => {
    // 0.5 s tone, 0.6 s low noise-free gap with tiny tone, 0.5 s tone
    const x = new Float32Array(Math.round(1.6 * fs));
    const tone = sine(500, fs, x.length, 0.5);
    const quiet = sine(500, fs, x.length, 0.001); // −63 dBFS peak
    for (let i = 0; i < x.length; i++) x[i] = i < 0.48 * fs || i >= 1.08 * fs ? tone[i] : quiet[i];
    const s = computeStats(x, fs);
    expect(s.silenceRegions.length).toBe(1);
    expect(s.silenceRegions[0].startS).toBeCloseTo(0.48, 2);
    expect(s.silenceRegions[0].endS).toBeCloseTo(1.08, 2);
    expect(s.noiseFloorDbfsEstimate).toBeCloseTo(20 * Math.log10(0.001 / Math.SQRT2), 0);
    expect(s.snrDbEstimate).not.toBeNull();
    expect(s.snrDbEstimate!).toBeCloseTo(20 * Math.log10(0.5 / 0.001), 0);
  });
});

describe('preprocessForAsr', () => {
  it('synthetic 16 kHz mono: no mono/resample, DC removed, no normalization', () => {
    const x = sine(300, 16000, 16000, 0.3).map((v) => v + 0.1);
    const r = preprocessForAsr(signalOf([x], 16000));
    expect(r.steps.map((s) => s.id)).toEqual(['mono', 'resample', 'dc', 'normalize']);
    expect(r.steps.find((s) => s.id === 'mono')!.applied).toBe(false);
    expect(r.steps.find((s) => s.id === 'mono')!.reason).toBe('Le signal est déjà mono');
    expect(r.steps.find((s) => s.id === 'resample')!.applied).toBe(false);
    expect(r.steps.find((s) => s.id === 'normalize')!.applied).toBe(false);
    expect(r.asrInput.length).toBe(16000);
    expect(r.asrSampleRate).toBe(16000);
    let mean = 0;
    for (const v of r.asrInput) mean += v;
    expect(Math.abs(mean / 16000)).toBeLessThan(1e-5);
  });

  it.skipIf(!hasRealWav)('real 48 kHz stereo clip → 16 kHz mono, duration preserved', () => {
    const sig = decodeWav(new Uint8Array(readFileSync(REAL_WAV)));
    const durationIn = sig.channels[0].length / sig.sampleRate;

    const t0 = performance.now();
    const r = preprocessForAsr(sig);
    const preprocessMs = performance.now() - t0;

    expect(r.asrSampleRate).toBe(16000);
    expect(r.originalSampleRate).toBe(48000);
    expect(r.monoOriginal.length).toBe(sig.channels[0].length);
    expect(Math.abs(r.asrInput.length / 16000 - durationIn)).toBeLessThan(0.001);
    const mono = r.steps.find((s) => s.id === 'mono')!;
    const res = r.steps.find((s) => s.id === 'resample')!;
    expect(mono.applied).toBe(true);
    expect(mono.before.channels).toBe(2);
    expect(mono.after.channels).toBe(1);
    expect(res.applied).toBe(true);
    expect(res.reason).toContain('48 000 Hz → 16 000 Hz');
    expect(res.after.sampleRate).toBe(16000);
    expect(r.statsAfter.sampleRate).toBe(16000);
    expect(r.validation.ok).toBe(true);

    const t1 = performance.now();
    const st = computeStft(r.asrInput, 16000);
    const stftMs = performance.now() - t1;
    console.log(
      `[perf] real clip ${durationIn.toFixed(2)} s (48 kHz stereo): preprocessForAsr ${preprocessMs.toFixed(1)} ms, ` +
        `computeStft ${stftMs.toFixed(1)} ms (${st.numFrames} frames × ${st.numBins} bins)`,
    );
    console.log(
      `[stats] peak ${r.statsBefore.peakDbfs.toFixed(1)} dBFS, rms ${r.statsBefore.rmsDbfs.toFixed(1)} dBFS, ` +
        `noise floor est. ${r.statsBefore.noiseFloorDbfsEstimate.toFixed(1)} dBFS, SNR est. ${r.statsBefore.snrDbEstimate?.toFixed(1)} dB`,
    );
  });
});

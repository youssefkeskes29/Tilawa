import { describe, expect, it } from 'vitest';
import { computeMel, computeSpectrum, computeStft, fftInPlace, hzToMel, makeWindow, melFilterBank, melToHz, nextPow2 } from './index';

// Synthetic test signals only (sines, impulses, chirps, random noise).

function sine(freq: number, fs: number, n: number, amp = 1): Float32Array {
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = amp * Math.sin((2 * Math.PI * freq * i) / fs);
  return x;
}

/** Deterministic pseudo-random generator (LCG) so tests are reproducible. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296 - 0.5;
  };
}

describe('nextPow2', () => {
  it('rounds up to a power of two', () => {
    expect(nextPow2(1)).toBe(1);
    expect(nextPow2(400)).toBe(512);
    expect(nextPow2(512)).toBe(512);
    expect(nextPow2(513)).toBe(1024);
  });
});

describe('fftInPlace', () => {
  it('matches a naive O(N²) DFT on random input', () => {
    const N = 256;
    const r = rng(42);
    const xr = new Float64Array(N);
    const xi = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      xr[i] = r();
      xi[i] = r();
    }
    const re = Float64Array.from(xr);
    const im = Float64Array.from(xi);
    fftInPlace(re, im);
    let maxErr = 0;
    for (let k = 0; k < N; k++) {
      let sr = 0;
      let si = 0;
      for (let n = 0; n < N; n++) {
        const a = (-2 * Math.PI * k * n) / N;
        sr += xr[n] * Math.cos(a) - xi[n] * Math.sin(a);
        si += xr[n] * Math.sin(a) + xi[n] * Math.cos(a);
      }
      maxErr = Math.max(maxErr, Math.abs(sr - re[k]), Math.abs(si - im[k]));
    }
    expect(maxErr).toBeLessThan(1e-6);
  });

  it('impulse gives a flat spectrum', () => {
    const re = new Float64Array(64);
    const im = new Float64Array(64);
    re[0] = 1;
    fftInPlace(re, im);
    for (let k = 0; k < 64; k++) {
      expect(re[k]).toBeCloseTo(1, 10);
      expect(im[k]).toBeCloseTo(0, 10);
    }
  });

  it('sine at an exact bin peaks at that bin', () => {
    const N = 128;
    const k0 = 10;
    const re = new Float64Array(N);
    const im = new Float64Array(N);
    for (let n = 0; n < N; n++) re[n] = Math.sin((2 * Math.PI * k0 * n) / N);
    fftInPlace(re, im);
    const mags = Array.from({ length: N / 2 + 1 }, (_, k) => Math.hypot(re[k], im[k]));
    expect(mags.indexOf(Math.max(...mags))).toBe(k0);
    expect(mags[k0]).toBeCloseTo(N / 2, 6);
  });

  it('rejects non power-of-two lengths', () => {
    expect(() => fftInPlace(new Float64Array(100), new Float64Array(100))).toThrow();
  });
});

describe('makeWindow', () => {
  it('periodic Hann: 0 at n = 0, 1 at n = N/2', () => {
    const w = makeWindow('hann', 400);
    expect(w[0]).toBeCloseTo(0, 6);
    expect(w[200]).toBeCloseTo(1, 6);
    expect(w[100]).toBeCloseTo(0.5, 6);
  });
});

describe('computeSpectrum', () => {
  const fs = 16000;
  it('finds 440 Hz and 1000 Hz within one bin', () => {
    const n = 4096;
    const a = sine(440, fs, n, 0.5);
    const b = sine(1000, fs, n, 0.5);
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = a[i] + b[i];
    const s = computeSpectrum(x, fs);
    expect(s.fftSize).toBe(4096);
    expect(s.resolutionHz).toBeCloseTo(fs / s.fftSize, 10);
    expect(s.freqsHz.length).toBe(s.fftSize / 2 + 1);
    const top = s.peaks.slice(0, 2).map((p) => p.freqHz).sort((u, v) => u - v);
    expect(Math.abs(top[0] - 440)).toBeLessThanOrEqual(s.resolutionHz);
    expect(Math.abs(top[1] - 1000)).toBeLessThanOrEqual(s.resolutionHz);
  });

  it('a 0 dBFS sine reads 0 dB ± 1 dB with Hann', () => {
    const x = sine(1000, fs, 2048, 1);
    const s = computeSpectrum(x, fs, { window: 'hann' });
    expect(Math.abs(s.peaks[0].magnitudeDb)).toBeLessThan(1);
    expect(Math.abs(s.peaks[0].freqHz - 1000)).toBeLessThanOrEqual(s.resolutionHz);
  });

  it('honours start/length/fftSize', () => {
    const x = sine(2000, fs, 8000);
    const s = computeSpectrum(x, fs, { start: 1000, length: 1024, fftSize: 1024 });
    expect(s.fftSize).toBe(1024);
    expect(s.resolutionHz).toBeCloseTo(15.625, 10);
    expect(Math.abs(s.peaks[0].freqHz - 2000)).toBeLessThanOrEqual(s.resolutionHz);
  });
});

describe('computeStft', () => {
  const fs = 16000;
  it('uses the default 25 ms / 10 ms framing and the numFrames formula', () => {
    const N = 16000;
    const st = computeStft(new Float32Array(N), fs);
    expect(st.frameLength).toBe(400);
    expect(st.hopLength).toBe(160);
    expect(st.fftSize).toBe(512);
    expect(st.numBins).toBe(257);
    expect(st.numFrames).toBe(1 + Math.floor((N - 400) / 160));
    expect(st.powerDb.length).toBe(st.numFrames * st.numBins);
    expect(st.timesS[0]).toBeCloseTo(200 / fs, 6);
  });

  it('zero-pads a signal shorter than one frame into a single frame', () => {
    const st = computeStft(new Float32Array(100), fs);
    expect(st.numFrames).toBe(1);
  });

  it("a chirp's peak frequency increases over time", () => {
    const N = fs; // 1 s, 200 Hz → 6000 Hz linear chirp
    const f0 = 200;
    const f1 = 6000;
    const x = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const t = i / fs;
      x[i] = Math.sin(2 * Math.PI * (f0 * t + ((f1 - f0) / 2) * t * t));
    }
    const st = computeStft(x, fs);
    const peakHz = (m: number) => {
      let best = 0;
      for (let k = 1; k < st.numBins; k++) if (st.powerDb[m * st.numBins + k] > st.powerDb[m * st.numBins + best]) best = k;
      return st.freqsHz[best];
    };
    const frames = [0, Math.floor(st.numFrames / 4), Math.floor(st.numFrames / 2), Math.floor((3 * st.numFrames) / 4), st.numFrames - 1];
    const peaks = frames.map(peakHz);
    for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeGreaterThan(peaks[i - 1]);
    // The instantaneous frequency at the centre of frame m is f0 + (f1 − f0)·t.
    const mid = frames[2];
    const expected = f0 + (f1 - f0) * st.timesS[mid];
    expect(Math.abs(peakHz(mid) - expected)).toBeLessThan(2 * (fs / st.fftSize));
  });
});

describe('Mel', () => {
  it('hzToMel(1000) ≈ 1000 and melToHz inverts it', () => {
    expect(Math.abs(hzToMel(1000) - 1000)).toBeLessThan(0.5);
    expect(melToHz(hzToMel(3456))).toBeCloseTo(3456, 6);
  });

  it('filter bank has shape [nMels × numBins], peaks near centres, increasing centres', () => {
    const fs = 16000;
    const fftSize = 512;
    const nMels = 80;
    const fb = melFilterBank(nMels, fftSize, fs);
    expect(fb.numBins).toBe(257);
    expect(fb.weights.length).toBe(nMels * 257);
    const binHz = fs / fftSize;
    for (let m = 0; m < nMels; m++) {
      if (m > 0) expect(fb.centerFreqsHz[m]).toBeGreaterThan(fb.centerFreqsHz[m - 1]);
      let best = 0;
      for (let k = 0; k < fb.numBins; k++) if (fb.weights[m * fb.numBins + k] > fb.weights[m * fb.numBins + best]) best = k;
      expect(fb.weights[m * fb.numBins + best]).toBeGreaterThan(0);
      expect(fb.weights[m * fb.numBins + best]).toBeLessThanOrEqual(1);
      expect(Math.abs(best * binHz - fb.centerFreqsHz[m])).toBeLessThanOrEqual(binHz);
    }
  });

  it('log-Mel has numFrames × nMels values and a tone lights the right band', () => {
    const fs = 16000;
    const st = computeStft(sine(1000, fs, fs), fs);
    const mel = computeMel(st);
    expect(mel.nMels).toBe(80);
    expect(mel.numFrames).toBe(st.numFrames);
    expect(mel.logMel.length).toBe(st.numFrames * 80);
    expect(mel.filterBank.length).toBe(80 * st.numBins);
    expect(mel.fMaxHz).toBe(8000);
    // Strongest band in a middle frame is the one centred closest to 1 kHz (±1 band).
    const t = Math.floor(st.numFrames / 2);
    let best = 0;
    for (let m = 0; m < 80; m++) if (mel.logMel[t * 80 + m] > mel.logMel[t * 80 + best]) best = m;
    let closest = 0;
    for (let m = 0; m < 80; m++) if (Math.abs(mel.centerFreqsHz[m] - 1000) < Math.abs(mel.centerFreqsHz[closest] - 1000)) closest = m;
    expect(Math.abs(best - closest)).toBeLessThanOrEqual(1);
  });
});

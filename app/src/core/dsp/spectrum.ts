import type { SpectrumResult, WindowType } from '../contracts';
import { fftInPlace, nextPow2 } from './fft';
import { makeWindow } from './window';

/** Avoids log10(0) = −∞ for exactly zero bins (floor at −200 dB). */
const MAG_EPS = 1e-10;

/**
 * Magnitude spectrum of one segment of x, in dB relative to a full-scale sine.
 *
 * 1. Take `length` samples from `start`, multiply by the window w[n],
 *    zero-pad to `fftSize` (zero-padding interpolates the spectrum, it does not
 *    add resolution).
 * 2. X[k] = Σ x[n] w[n] e^{-j2πkn/N} (FFT), bins k = 0 … N/2 (real signal:
 *    the other half is the complex conjugate mirror).
 * 3. Amplitude scaling: a sine of amplitude A gives |X[k₀]| = A · Σw / 2, so
 *    A ≈ 2|X[k]| / Σw. Hence a 0 dBFS sine (A = 1) reads ≈ 0 dB.
 *    magnitudeDb = 20 log10(2|X[k]| / Σw).
 * 4. Bin k corresponds to f_k = k · fs / N, resolution Δf = fs / N.
 *    The highest frequency is the Nyquist frequency fs/2 (k = N/2).
 * 5. Peaks = local maxima (larger than both neighbours), strongest first.
 */
export function computeSpectrum(
  x: Float32Array,
  sampleRate: number,
  opts: { fftSize?: number; window?: WindowType; start?: number; length?: number; maxPeaks?: number } = {},
): SpectrumResult {
  const windowType: WindowType = opts.window ?? 'hann';
  const start = Math.max(0, Math.min(x.length, Math.floor(opts.start ?? 0)));
  const available = x.length - start;
  let segLength = Math.max(0, Math.min(available, Math.floor(opts.length ?? available)));
  const fftSize = opts.fftSize !== undefined ? nextPow2(opts.fftSize) : nextPow2(Math.max(2, segLength));
  // If the segment is longer than the FFT, only its first fftSize samples are analysed.
  segLength = Math.min(segLength, fftSize);
  const maxPeaks = opts.maxPeaks ?? 5;

  const w = makeWindow(windowType, segLength);
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  let windowSum = 0;
  for (let n = 0; n < segLength; n++) {
    re[n] = x[start + n] * w[n];
    windowSum += w[n];
  }
  fftInPlace(re, im);

  const numBins = fftSize / 2 + 1;
  const freqsHz = new Float32Array(numBins);
  const magnitudeDb = new Float32Array(numBins);
  const scale = windowSum > 0 ? 2 / windowSum : 0;
  for (let k = 0; k < numBins; k++) {
    freqsHz[k] = (k * sampleRate) / fftSize;
    // DC and Nyquist bins have no mirror image, so they are not doubled.
    const binScale = k === 0 || k === fftSize / 2 ? scale / 2 : scale;
    const mag = Math.hypot(re[k], im[k]) * binScale;
    magnitudeDb[k] = 20 * Math.log10(mag + MAG_EPS);
  }

  const peaks: { freqHz: number; magnitudeDb: number }[] = [];
  for (let k = 1; k < numBins - 1; k++) {
    if (magnitudeDb[k] > magnitudeDb[k - 1] && magnitudeDb[k] >= magnitudeDb[k + 1]) {
      peaks.push({ freqHz: freqsHz[k], magnitudeDb: magnitudeDb[k] });
    }
  }
  peaks.sort((a, b) => b.magnitudeDb - a.magnitudeDb);

  return {
    fftSize,
    sampleRate,
    resolutionHz: sampleRate / fftSize,
    freqsHz,
    magnitudeDb,
    peaks: peaks.slice(0, maxPeaks),
    window: windowType,
  };
}

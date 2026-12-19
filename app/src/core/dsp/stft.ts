import type { StftResult, WindowType } from '../contracts';
import { fftInPlace, nextPow2 } from './fft';
import { makeWindow } from './window';

/** Power floor: 10 log10(1e-12) = −120 dB, avoids log10(0). */
const POWER_EPS = 1e-12;

/**
 * Short-Time Fourier Transform (spectrogram).
 *
 * Speech is not stationary, so we analyse short overlapping frames in which it
 * is approximately stationary:
 *
 *     X(m, k) = Σ_n x[n] · w[n − mH] · e^{-j2πk(n − mH)/N}
 *
 * m = frame index, H = hop length, L = frame (window) length, N = FFT size.
 * Defaults are the usual ASR ones: L = 25 ms (400 samples at 16 kHz),
 * H = 10 ms (160 samples), Hann window, N = nextPow2(L) = 512.
 *
 * Number of frames: 1 + floor((len − L) / H) when len ≥ L; a shorter signal is
 * zero-padded into a single frame. Time resolution ≈ L / fs, frequency
 * resolution fs / N: the time–frequency trade-off.
 *
 * Output: powerDb[m][k] = 10 log10(|X(m,k)|² + 1e-12), row-major.
 */
export function computeStft(
  x: Float32Array,
  sampleRate: number,
  opts: { frameLength?: number; hopLength?: number; fftSize?: number; window?: WindowType } = {},
): StftResult {
  const frameLength = Math.max(1, Math.floor(opts.frameLength ?? Math.round(0.025 * sampleRate)));
  const hopLength = Math.max(1, Math.floor(opts.hopLength ?? Math.round(0.01 * sampleRate)));
  const fftSize = Math.max(nextPow2(opts.fftSize ?? frameLength), nextPow2(frameLength));
  const windowType: WindowType = opts.window ?? 'hann';
  const w = makeWindow(windowType, frameLength);

  const numFrames = x.length >= frameLength ? 1 + Math.floor((x.length - frameLength) / hopLength) : 1;
  const numBins = fftSize / 2 + 1;

  const freqsHz = new Float32Array(numBins);
  for (let k = 0; k < numBins; k++) freqsHz[k] = (k * sampleRate) / fftSize;
  const timesS = new Float32Array(numFrames);
  const powerDb = new Float32Array(numFrames * numBins);

  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  for (let m = 0; m < numFrames; m++) {
    const offset = m * hopLength;
    re.fill(0);
    im.fill(0);
    for (let n = 0; n < frameLength; n++) {
      const idx = offset + n;
      re[n] = idx < x.length ? x[idx] * w[n] : 0; // zero-pad past the end
    }
    fftInPlace(re, im);
    const row = m * numBins;
    for (let k = 0; k < numBins; k++) {
      powerDb[row + k] = 10 * Math.log10(re[k] * re[k] + im[k] * im[k] + POWER_EPS);
    }
    timesS[m] = (offset + frameLength / 2) / sampleRate; // centre of the frame
  }

  return { frameLength, hopLength, fftSize, window: windowType, sampleRate, numFrames, numBins, timesS, freqsHz, powerDb };
}

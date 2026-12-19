import type { MelResult, StftResult } from '../contracts';

/** Floor added before log10 so that empty filters give a finite value (−10). */
const MEL_EPS = 1e-10;

/**
 * Hz → Mel (HTK formula): m = 2595 · log10(1 + f / 700).
 * The Mel scale models pitch perception: roughly linear below 1 kHz,
 * logarithmic above. By construction hzToMel(1000) ≈ 1000.
 */
export function hzToMel(hz: number): number {
  return 2595 * Math.log10(1 + hz / 700);
}

/** Mel → Hz, inverse of hzToMel: f = 700 · (10^{m/2595} − 1). */
export function melToHz(mel: number): number {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

/**
 * Triangular Mel filter bank.
 *
 * nMels + 2 points are placed equally spaced on the Mel scale between fMin and
 * fMax, then converted back to Hz: f_0 < f_1 < … < f_{nMels+1}. Filter m
 * (1 … nMels) is a triangle rising from f_{m−1} to 1 at its centre f_m and
 * falling back to 0 at f_{m+1}:
 *
 *     H_m(f) = (f − f_{m−1}) / (f_m − f_{m−1})   for f_{m−1} ≤ f ≤ f_m
 *            = (f_{m+1} − f) / (f_{m+1} − f_m)   for f_m ≤ f ≤ f_{m+1}
 *
 * evaluated at the FFT bin frequencies f_k = k · fs / N. Low filters are
 * narrow (fine resolution), high filters wide: like the cochlea.
 *
 * Returns weights row-major [nMels][numBins], numBins = N/2 + 1.
 */
export function melFilterBank(
  nMels: number,
  fftSize: number,
  sampleRate: number,
  fMin = 0,
  fMax = sampleRate / 2,
): { weights: Float32Array; centerFreqsHz: Float32Array; numBins: number } {
  const numBins = Math.floor(fftSize / 2) + 1;
  const melMin = hzToMel(fMin);
  const melMax = hzToMel(fMax);
  const pointsHz = new Float64Array(nMels + 2);
  for (let i = 0; i < nMels + 2; i++) {
    pointsHz[i] = melToHz(melMin + ((melMax - melMin) * i) / (nMels + 1));
  }

  const weights = new Float32Array(nMels * numBins);
  const centerFreqsHz = new Float32Array(nMels);
  for (let m = 0; m < nMels; m++) {
    const left = pointsHz[m];
    const centre = pointsHz[m + 1];
    const right = pointsHz[m + 2];
    centerFreqsHz[m] = centre;
    for (let k = 0; k < numBins; k++) {
      const f = (k * sampleRate) / fftSize;
      let h = 0;
      if (f > left && f <= centre) h = (f - left) / (centre - left);
      else if (f > centre && f < right) h = (right - f) / (right - centre);
      weights[m * numBins + k] = h;
    }
  }
  return { weights, centerFreqsHz, numBins };
}

/**
 * Log-Mel spectrogram from an STFT.
 *
 * For each frame t and filter m:  E(t, m) = Σ_k H_m(f_k) · |X(t, k)|²,
 * logMel(t, m) = log10(E(t, m) + 1e-10).
 * The power |X|² is recovered from the STFT dB values: 10^{dB/10}.
 * This is the kind of feature (80 log-Mel bands, 25 ms / 10 ms) that speech
 * recognition models such as FastConformer take as input.
 */
export function computeMel(stft: StftResult, opts: { nMels?: number; fMin?: number; fMax?: number } = {}): MelResult {
  const nMels = opts.nMels ?? 80;
  const fMinHz = opts.fMin ?? 0;
  const fMaxHz = opts.fMax ?? stft.sampleRate / 2;
  const { weights, centerFreqsHz, numBins } = melFilterBank(nMels, stft.fftSize, stft.sampleRate, fMinHz, fMaxHz);

  const logMel = new Float32Array(stft.numFrames * nMels);
  const power = new Float64Array(numBins);
  for (let t = 0; t < stft.numFrames; t++) {
    const row = t * stft.numBins;
    for (let k = 0; k < numBins; k++) power[k] = Math.pow(10, stft.powerDb[row + k] / 10);
    for (let m = 0; m < nMels; m++) {
      let energy = 0;
      const wRow = m * numBins;
      for (let k = 0; k < numBins; k++) {
        const wk = weights[wRow + k];
        if (wk !== 0) energy += wk * power[k];
      }
      logMel[t * nMels + m] = Math.log10(energy + MEL_EPS);
    }
  }

  return { nMels, numFrames: stft.numFrames, fMinHz, fMaxHz, centerFreqsHz, filterBank: weights, numBins, logMel };
}

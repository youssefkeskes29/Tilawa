import type { AudioSignal } from '../contracts';

/** Mono downmix: y[n] = (1/C) Σ_c x_c[n] (average of the C channels). */
export function toMono(signal: AudioSignal): Float32Array {
  const chans = signal.channels;
  if (chans.length === 0) return new Float32Array(0);
  if (chans.length === 1) return new Float32Array(chans[0]);
  const n = Math.min(...chans.map((c) => c.length));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < chans.length; c++) s += chans[c][i];
    out[i] = s / chans.length;
  }
  return out;
}

/**
 * DC removal: y[n] = x[n] − mean(x).
 * A constant offset (cheap microphones/ADCs) carries no information, adds a
 * spike at 0 Hz in the spectrum and biases RMS measurements.
 */
export function removeDc(x: Float32Array): Float32Array {
  const out = new Float32Array(x.length);
  if (x.length === 0) return out;
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i];
  const mean = sum / x.length;
  for (let i = 0; i < x.length; i++) out[i] = x[i] - mean;
  return out;
}

/**
 * Peak normalization FOR DISPLAY ONLY: gain g = targetPeak / max|x|, y = g·x.
 * Not applied to the model input (the model normalizes its own features).
 * Silence (peak 0) is returned unchanged with gain 1.
 */
export function normalizePeak(x: Float32Array, targetPeak = 0.95): { samples: Float32Array; gain: number } {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const gain = peak > 0 ? targetPeak / peak : 1;
  const samples = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) samples[i] = x[i] * gain;
  return { samples, gain };
}

/**
 * Min/max envelope for drawing a waveform: the range [start, end) is split
 * into `buckets` equal slices and each slice keeps its minimum and maximum
 * sample. Unlike plain decimation, short peaks are never lost on screen.
 */
export function waveformEnvelope(
  x: Float32Array,
  buckets: number,
  start = 0,
  end = x.length,
): { min: Float32Array; max: Float32Array } {
  const nb = Math.max(0, Math.floor(buckets));
  const min = new Float32Array(nb);
  const max = new Float32Array(nb);
  const s = Math.max(0, Math.min(x.length, Math.floor(start)));
  const e = Math.max(s, Math.min(x.length, Math.floor(end)));
  const span = e - s;
  if (span === 0) return { min, max };
  for (let b = 0; b < nb; b++) {
    const from = s + Math.floor((b * span) / nb);
    // Every bucket holds at least one sample (when buckets > samples, samples repeat).
    const to = Math.max(from + 1, s + Math.floor(((b + 1) * span) / nb));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = from; i < Math.min(to, e); i++) {
      if (x[i] < lo) lo = x[i];
      if (x[i] > hi) hi = x[i];
    }
    min[b] = lo;
    max[b] = hi;
  }
  return { min, max };
}

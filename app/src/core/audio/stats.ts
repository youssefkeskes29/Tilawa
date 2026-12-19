import type { SignalStats, SilenceRegion, ValidationIssue, ValidationResult } from '../contracts';

/** Default silence threshold for 30 ms frames, in dBFS. */
export const DEFAULT_SILENCE_THRESHOLD_DBFS = -45;
/** Analysis frame used for silence, noise floor and speech detection. */
const FRAME_MS = 30;
/** A sample is counted as clipped when |x| ≥ this value. */
const CLIP_LEVEL = 0.999;

/** Validation thresholds (see validateRecording). */
export const VALIDATION_LIMITS = {
  minDurationS: 0.5,
  maxDurationS: 60,
  /** Same rule as Tilawi's detectSpeech: ≥ 300 ms of 30 ms frames with RMS > 0.003 (≈ −50 dBFS). */
  voicedRmsThreshold: 0.003,
  minVoicedMs: 300,
  /** Clipping warning above 0.1 % of samples. */
  maxClippingRatio: 0.001,
} as const;

/** Level in dBFS: 20 log10(a) with full scale = 1. −Infinity for a = 0. */
function toDbfs(a: number): number {
  return a > 0 ? 20 * Math.log10(a) : -Infinity;
}

/**
 * Measured statistics of a mono signal (see SignalStats).
 *
 *  - peak = max |x[n]|, peakDbfs = 20 log10(peak)
 *  - RMS = sqrt( (1/N) Σ x[n]² ), rmsDbfs = 20 log10(RMS)
 *    (a sine of amplitude A has RMS = A/√2, i.e. −3 dB below its peak)
 *  - clipping: samples with |x| ≥ 0.999 (the ADC saturated)
 *  - silence: 30 ms frames whose RMS is below the threshold (default −45 dBFS),
 *    consecutive silent frames merged into regions
 *  - noise floor (ESTIMATE): RMS of the quietest 10 % of frames
 *  - SNR (ESTIMATE): 20 log10(RMS of frames above the threshold / noise floor RMS);
 *    null when there are no such frames or the noise floor is exactly 0.
 */
export function computeStats(
  x: Float32Array,
  sampleRate: number,
  silenceThresholdDbfs: number = DEFAULT_SILENCE_THRESHOLD_DBFS,
): SignalStats {
  const n = x.length;
  let peak = 0;
  let sumSq = 0;
  let clipped = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    sumSq += x[i] * x[i];
    if (a >= CLIP_LEVEL) clipped++;
  }
  const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;

  // Frame-level analysis (the last frame may be shorter).
  const frameLen = Math.max(1, Math.round((FRAME_MS / 1000) * sampleRate));
  const frameMs: number[] = []; // mean square of each frame
  const frameStart: number[] = [];
  const frameEnd: number[] = [];
  for (let s = 0; s < n; s += frameLen) {
    const e = Math.min(n, s + frameLen);
    let acc = 0;
    for (let i = s; i < e; i++) acc += x[i] * x[i];
    frameMs.push(acc / (e - s));
    frameStart.push(s);
    frameEnd.push(e);
  }

  // Silence regions: a frame is silent when its RMS (dBFS) < threshold.
  const silenceRegions: SilenceRegion[] = [];
  let silentSamples = 0;
  const isSpeech: boolean[] = [];
  for (let f = 0; f < frameMs.length; f++) {
    const silent = toDbfs(Math.sqrt(frameMs[f])) < silenceThresholdDbfs;
    isSpeech.push(!silent);
    if (!silent) continue;
    silentSamples += frameEnd[f] - frameStart[f];
    const startS = frameStart[f] / sampleRate;
    const endS = frameEnd[f] / sampleRate;
    const last = silenceRegions[silenceRegions.length - 1];
    if (last && Math.abs(last.endS - startS) < 1e-9) last.endS = endS;
    else silenceRegions.push({ startS, endS });
  }

  // Noise floor ESTIMATE: quietest 10 % of frames (at least one).
  let noiseRms = 0;
  if (frameMs.length > 0) {
    const sorted = [...frameMs].sort((a, b) => a - b);
    const count = Math.max(1, Math.ceil(sorted.length * 0.1));
    let acc = 0;
    for (let i = 0; i < count; i++) acc += sorted[i];
    noiseRms = Math.sqrt(acc / count);
  }

  // SNR ESTIMATE: speech frames (above threshold) vs noise floor.
  let snrDbEstimate: number | null = null;
  let speechAcc = 0;
  let speechCount = 0;
  for (let f = 0; f < frameMs.length; f++) {
    if (isSpeech[f]) {
      speechAcc += frameMs[f];
      speechCount++;
    }
  }
  if (speechCount > 0 && noiseRms > 0) {
    snrDbEstimate = 20 * Math.log10(Math.sqrt(speechAcc / speechCount) / noiseRms);
  }

  return {
    numSamples: n,
    sampleRate,
    durationS: sampleRate > 0 ? n / sampleRate : 0,
    peak,
    peakDbfs: toDbfs(peak),
    rms,
    rmsDbfs: toDbfs(rms),
    clippedSamples: clipped,
    clippingRatio: n > 0 ? clipped / n : 0,
    silenceRegions,
    silenceRatio: n > 0 ? silentSamples / n : 0,
    silenceThresholdDbfs,
    noiseFloorDbfsEstimate: toDbfs(noiseRms),
    snrDbEstimate,
  };
}

/**
 * Milliseconds of "voiced" signal, same rule as Tilawi's detectSpeech: count
 * the complete 30 ms frames whose RMS exceeds 0.003 (≈ −50 dBFS).
 */
export function voicedMilliseconds(x: Float32Array, sampleRate: number): number {
  const frame = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const thresholdSq = VALIDATION_LIMITS.voicedRmsThreshold ** 2;
  let voiced = 0;
  for (let s = 0; s + frame <= x.length; s += frame) {
    let acc = 0;
    for (let i = s; i < s + frame; i++) acc += x[i] * x[i];
    if (acc / frame > thresholdSq) voiced++;
  }
  return voiced * FRAME_MS;
}

/**
 * Checks a recording before sending it to the model.
 *  - empty      (error)   no samples
 *  - too_short  (error)   duration < 0.5 s
 *  - silent     (error)   < 300 ms of 30 ms frames above −50 dBFS (Tilawi detectSpeech rule)
 *  - clipping   (warning) more than 0.1 % of samples at |x| ≥ 0.999
 *  - too_long   (warning) duration > 60 s
 * ok = no error-level issue.
 */
export function validateRecording(x: Float32Array, sampleRate: number): ValidationResult {
  const issues: ValidationIssue[] = [];
  if (x.length === 0) {
    issues.push({ code: 'empty', severity: 'error', message: 'Enregistrement vide : aucun échantillon reçu.' });
    return { ok: false, issues };
  }
  const durationS = x.length / sampleRate;
  if (durationS < VALIDATION_LIMITS.minDurationS) {
    issues.push({
      code: 'too_short',
      severity: 'error',
      message: `Enregistrement trop court (${durationS.toFixed(2)} s, minimum ${VALIDATION_LIMITS.minDurationS} s).`,
    });
  }
  const voicedMs = voicedMilliseconds(x, sampleRate);
  if (voicedMs < VALIDATION_LIMITS.minVoicedMs) {
    issues.push({
      code: 'silent',
      severity: 'error',
      message: `Aucune voix détectée : ${voicedMs} ms au-dessus de −50 dBFS (minimum ${VALIDATION_LIMITS.minVoicedMs} ms).`,
    });
  }
  let clipped = 0;
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) >= CLIP_LEVEL) clipped++;
  const ratio = clipped / x.length;
  if (ratio > VALIDATION_LIMITS.maxClippingRatio) {
    issues.push({
      code: 'clipping',
      severity: 'warning',
      message: `Saturation : ${clipped} échantillons écrêtés (${(ratio * 100).toFixed(2)} %). Éloignez le micro ou parlez moins fort.`,
    });
  }
  if (durationS > VALIDATION_LIMITS.maxDurationS) {
    issues.push({
      code: 'too_long',
      severity: 'warning',
      message: `Enregistrement long (${durationS.toFixed(1)} s, au-delà de ${VALIDATION_LIMITS.maxDurationS} s) : l'analyse sera plus lente.`,
    });
  }
  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}

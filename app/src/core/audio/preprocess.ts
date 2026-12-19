import type { AudioSignal, PreprocessReport, PreprocessStep } from '../contracts';
import { removeDc, toMono } from './basic';
import { resample } from './resample';
import { computeStats, validateRecording } from './stats';

/** Sample rate expected by the ASR model. */
export const ASR_SAMPLE_RATE = 16000 as const;

type Snapshot = PreprocessStep['before'];

function snapshot(channels: Float32Array[], sampleRate: number): Snapshot {
  let peak = 0;
  let sumSq = 0;
  let total = 0;
  for (const c of channels) {
    for (let i = 0; i < c.length; i++) {
      const a = Math.abs(c[i]);
      if (a > peak) peak = a;
      sumSq += c[i] * c[i];
    }
    total += c.length;
  }
  const numSamples = channels.length > 0 ? channels[0].length : 0;
  return {
    sampleRate,
    channels: channels.length,
    numSamples,
    durationS: sampleRate > 0 ? numSamples / sampleRate : 0,
    peak,
    rms: total > 0 ? Math.sqrt(sumSq / total) : 0,
  };
}

function formatHz(hz: number): string {
  // "48 000" with a regular space as thousands separator (independent of the device locale).
  return String(Math.round(hz)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Prepares a recording for the speech model and documents each step:
 *   1. mono      average of the channels (the model has one input channel)
 *   2. resample  to 16 kHz with an anti-aliasing low-pass (the model was trained at 16 kHz)
 *   3. dc        subtract the mean (removes a constant offset)
 *   4. normalize NOT applied to the model input: the model graph normalizes its
 *                own features; peak normalization is used for display only.
 * Returns the model input plus before/after statistics and the validation result.
 */
export function preprocessForAsr(signal: AudioSignal): PreprocessReport {
  const steps: PreprocessStep[] = [];
  const originalSampleRate = signal.sampleRate;
  const numChannels = signal.channels.length;

  // 1. Mono
  const monoOriginal = toMono(signal);
  const beforeMono = snapshot(signal.channels, originalSampleRate);
  const afterMono = snapshot([monoOriginal], originalSampleRate);
  steps.push({
    id: 'mono',
    title: 'Conversion en mono',
    applied: numChannels > 1,
    reason:
      numChannels > 1
        ? `${numChannels} canaux moyennés en un seul : le modèle attend un signal mono`
        : 'Le signal est déjà mono',
    before: beforeMono,
    after: afterMono,
  });

  // 2. Resample to 16 kHz
  const needResample = originalSampleRate !== ASR_SAMPLE_RATE;
  const resampled = needResample ? resample(monoOriginal, originalSampleRate, ASR_SAMPLE_RATE) : monoOriginal;
  const afterResample = snapshot([resampled], ASR_SAMPLE_RATE);
  steps.push({
    id: 'resample',
    title: 'Rééchantillonnage à 16 kHz',
    applied: needResample,
    reason: needResample
      ? `${formatHz(originalSampleRate)} Hz → ${formatHz(ASR_SAMPLE_RATE)} Hz : le modèle attend 16 kHz` +
        (originalSampleRate > ASR_SAMPLE_RATE ? ' (filtre passe-bas à 8 kHz contre le repliement spectral)' : '')
      : 'Le signal est déjà à 16 000 Hz',
    before: afterMono,
    after: afterResample,
  });

  // 3. DC removal
  let sum = 0;
  for (let i = 0; i < resampled.length; i++) sum += resampled[i];
  const mean = resampled.length > 0 ? sum / resampled.length : 0;
  const asrInput = removeDc(resampled);
  const afterDc = snapshot([asrInput], ASR_SAMPLE_RATE);
  steps.push({
    id: 'dc',
    title: 'Suppression de la composante continue',
    applied: resampled.length > 0,
    reason:
      resampled.length > 0
        ? `Moyenne mesurée ${mean.toExponential(2)} soustraite : une composante continue ne porte aucune information`
        : 'Signal vide : rien à corriger',
    before: afterResample,
    after: afterDc,
  });

  // 4. Peak normalization: deliberately not applied to the model input.
  steps.push({
    id: 'normalize',
    title: 'Normalisation de crête',
    applied: false,
    reason:
      "Non appliquée à l'entrée du modèle : le modèle normalise lui-même ses caractéristiques. Elle sert uniquement à l'affichage",
    before: afterDc,
    after: afterDc,
  });

  return {
    steps,
    asrInput,
    asrSampleRate: ASR_SAMPLE_RATE,
    monoOriginal,
    originalSampleRate,
    statsBefore: computeStats(monoOriginal, originalSampleRate),
    statsAfter: computeStats(asrInput, ASR_SAMPLE_RATE),
    validation: validateRecording(monoOriginal, originalSampleRate),
  };
}

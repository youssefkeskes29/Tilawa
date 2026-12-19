import React from 'react';

import type { MelResult, StftResult } from '@/src/core/contracts';
import { HeatmapChart } from '@/src/ui/charts/HeatmapChart';
import { fmt, fmtHz } from '@/src/ui/format';

const kHz = (v: number) => (v >= 1000 ? `${fmt(v / 1000, v % 1000 ? 1 : 0)}k` : String(v));

/** Spectrogram |X(m,k)|² in dB from a real STFT. */
export function SpectrogramChart({ stft, height = 230 }: { stft: StftResult; height?: number }) {
  const t0 = stft.timesS[0] ?? 0;
  const t1 = stft.timesS[stft.numFrames - 1] ?? t0 + 0.01;
  return (
    <HeatmapChart
      data={stft.powerDb}
      numX={stft.numFrames}
      numY={stft.numBins}
      xDomain={[t0, t1]}
      yDomain={[0, stft.sampleRate / 2]}
      xLabel="temps (s)"
      yLabel="fréquence (Hz)"
      valueLabel="dB"
      yFormat={kHz}
      yReadout={(j) => fmtHz(stft.freqsHz[j] ?? 0)}
      height={height}
      label="Spectrogramme"
    />
  );
}

/** Log-Mel energies [frames × nMels], from the DSP module (independent analysis). */
export function LogMelChart({ mel, timesS, height = 200 }: { mel: MelResult; timesS: Float32Array; height?: number }) {
  let max = -Infinity;
  for (let i = 0; i < mel.logMel.length; i++) if (mel.logMel[i] > max) max = mel.logMel[i];
  const t0 = timesS[0] ?? 0;
  const t1 = timesS[mel.numFrames - 1] ?? t0 + 0.01;
  return (
    <HeatmapChart
      data={mel.logMel}
      numX={mel.numFrames}
      numY={mel.nMels}
      xDomain={[t0, t1]}
      yDomain={[0, mel.nMels]}
      xLabel="temps (s)"
      yLabel="bande Mel (indice)"
      valueLabel="log₁₀ E"
      valueRange={[max - 8, max]}
      yReadout={(j) => `#${j} (${fmtHz(mel.centerFreqsHz[j] ?? 0)})`}
      height={height}
      label="Énergies log-Mel"
    />
  );
}

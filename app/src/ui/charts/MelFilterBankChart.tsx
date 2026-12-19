import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import { Axes, DEFAULT_MARGINS, linear, useMeasuredWidth } from '@/src/ui/charts/axes';
import { PlotOverlay } from '@/src/ui/charts/overlay';
import { Readout } from '@/src/ui/charts/readout';
import { fmtHz } from '@/src/ui/format';

/** Triangular Mel filters: weights[nMels][numBins] over the FFT bin frequencies. */
export function MelFilterBankChart({
  weights,
  nMels,
  numBins,
  sampleRate,
  centerFreqsHz,
  height = 180,
}: {
  weights: Float32Array;
  nMels: number;
  numBins: number;
  sampleRate: number;
  centerFreqsHz: Float32Array;
  height?: number;
}) {
  const { c } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const m = DEFAULT_MARGINS;
  const pw = Math.max(10, width - m.left - m.right);
  const ph = height - m.top - m.bottom;
  const fMax = sampleRate / 2;
  const binHz = fMax / Math.max(1, numBins - 1);

  const paths = useMemo(() => {
    const x = linear(0, fMax, m.left, m.left + pw);
    const y = linear(0, 1, m.top + ph, m.top);
    let max = 0;
    for (let i = 0; i < weights.length; i++) if (weights[i] > max) max = weights[i];
    const norm = max > 0 ? 1 / max : 1;
    const out: string[] = [];
    for (let r = 0; r < nMels; r++) {
      let first = -1;
      let last = -1;
      for (let k = 0; k < numBins; k++) {
        if (weights[r * numBins + k] > 0) {
          if (first < 0) first = k;
          last = k;
        }
      }
      if (first < 0) continue;
      const a = Math.max(0, first - 1);
      const b = Math.min(numBins - 1, last + 1);
      let d = '';
      for (let k = a; k <= b; k++) d += `${k === a ? 'M' : 'L'}${x(k * binHz).toFixed(1)} ${y(weights[r * numBins + k] * norm).toFixed(1)}`;
      out.push(d);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weights, nMels, numBins, pw, ph, fMax]);

  const [hoverX, setHoverX] = useState<number | null>(null);
  const x = linear(0, fMax, m.left, m.left + pw);
  let read: [string, string][] = [['', `${nMels} filtres triangulaires (hauteur normalisée)`]];
  if (hoverX != null) {
    const hz = x.invert(hoverX + m.left);
    let best = 0;
    for (let i = 1; i < centerFreqsHz.length; i++) if (Math.abs(centerFreqsHz[i] - hz) < Math.abs(centerFreqsHz[best] - hz)) best = i;
    read = [
      ['f', fmtHz(hz)],
      ['filtre le plus proche', `#${best} (centre ${fmtHz(centerFreqsHz[best])})`],
    ];
  }

  return (
    <View onLayout={onLayout} style={{ width: '100%' }}>
      <Readout items={read} />
      <View style={{ height }}>
        <Svg width={width} height={height} accessibilityLabel="Banc de filtres Mel">
          <Rect x={m.left} y={m.top} width={pw} height={ph} fill={c.plotBg} />
          <Axes width={width} height={height} xDomain={[0, fMax]} yDomain={[0, 1]} xLabel="fréquence (Hz)" yLabel="poids" yTickCount={2} xFormat={(v) => (v >= 1000 ? `${v / 1000}k` : String(v))} />
          {paths.map((d, i) => (
            <Path key={i} d={d} fill="none" stroke={i % 2 ? c.signalAlt : c.signal} strokeWidth={1} />
          ))}
          {hoverX != null && <Line x1={hoverX + m.left} x2={hoverX + m.left} y1={m.top} y2={m.top + ph} stroke={c.cursor} />}
        </Svg>
        <PlotOverlay left={m.left} top={m.top} width={pw} height={ph} accessibilityLabel="Banc de filtres Mel" onHover={setHoverX} />
      </View>
    </View>
  );
}

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import type { SpectrumResult } from '@/src/core/contracts';
import { Axes, DEFAULT_MARGINS, linear, useMeasuredWidth } from '@/src/ui/charts/axes';
import { PlotOverlay } from '@/src/ui/charts/overlay';
import { Readout } from '@/src/ui/charts/readout';
import { fmt, fmtHz } from '@/src/ui/format';

/** Magnitude spectrum |X[k]| in dB versus frequency in Hz (max-decimated per pixel column). */
export function SpectrumChart({ spectrum, height = 200, dynamicRangeDb = 90 }: { spectrum: SpectrumResult; height?: number; dynamicRangeDb?: number }) {
  const { c, fonts } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const m = DEFAULT_MARGINS;
  const pw = Math.max(10, width - m.left - m.right);
  const ph = height - m.top - m.bottom;
  const { freqsHz: f, magnitudeDb: db } = spectrum;
  const fMax = f[f.length - 1] || spectrum.sampleRate / 2;

  const { yMax, yMin } = useMemo(() => {
    let mx = -Infinity;
    for (let i = 0; i < db.length; i++) if (db[i] > mx) mx = db[i];
    if (!Number.isFinite(mx)) mx = 0;
    const top = Math.ceil((mx + 5) / 10) * 10;
    return { yMax: top, yMin: top - dynamicRangeDb };
  }, [db, dynamicRangeDb]);

  const x = linear(0, fMax, m.left, m.left + pw);
  const y = linear(yMin, yMax, m.top + ph, m.top);

  const path = useMemo(() => {
    const cols = Math.max(2, Math.floor(pw));
    const n = db.length;
    let d = '';
    for (let col = 0; col < cols; col++) {
      const a = Math.floor((col * n) / cols);
      const b = Math.max(a + 1, Math.floor(((col + 1) * n) / cols));
      let mx = -Infinity;
      for (let i = a; i < b && i < n; i++) if (db[i] > mx) mx = db[i];
      const yy = y(Math.max(yMin, Math.min(yMax, mx)));
      d += `${col ? 'L' : 'M'}${(m.left + (col / (cols - 1)) * pw).toFixed(1)} ${yy.toFixed(1)}`;
    }
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, pw, ph, yMin, yMax]);

  const [hoverX, setHoverX] = useState<number | null>(null);
  let read: [string, string][] = [
    ['N', String(spectrum.fftSize)],
    ['Δf', fmtHz(spectrum.resolutionHz)],
  ];
  if (hoverX != null) {
    const hz = x.invert(hoverX + m.left);
    const k = Math.max(0, Math.min(f.length - 1, Math.round(hz / spectrum.resolutionHz)));
    read = [
      ['f', fmtHz(f[k])],
      ['k', String(k)],
      ['|X|', `${fmt(db[k], 1)} dB`],
    ];
  }
  const peaks = spectrum.peaks.slice(0, 5);

  return (
    <View onLayout={onLayout} style={{ width: '100%' }}>
      <Readout items={read} />
      <View style={{ height }}>
        <Svg width={width} height={height} accessibilityLabel="Spectre d’amplitude">
          <Rect x={m.left} y={m.top} width={pw} height={ph} fill={c.plotBg} />
          <Axes width={width} height={height} xDomain={[0, fMax]} yDomain={[yMin, yMax]} xLabel="fréquence (Hz)" yLabel="magnitude (dB)" xFormat={(v) => (v >= 1000 ? `${fmt(v / 1000, v % 1000 ? 1 : 0)}k` : String(v))} />
          <Path d={path} fill="none" stroke={c.signal} strokeWidth={1.2} />
          {peaks.map((p, i) => (
            <React.Fragment key={i}>
              <Circle cx={x(p.freqHz)} cy={y(Math.max(yMin, p.magnitudeDb))} r={3.5} fill="none" stroke={c.gold} strokeWidth={1.5} />
              <SvgText x={x(p.freqHz)} y={Math.max(m.top + 9, y(p.magnitudeDb) - 7)} fontSize={9.5} fill={c.gold} fontFamily={fonts.medium} textAnchor="middle">
                {i + 1}
              </SvgText>
            </React.Fragment>
          ))}
          {hoverX != null && <Line x1={hoverX + m.left} x2={hoverX + m.left} y1={m.top} y2={m.top + ph} stroke={c.cursor} />}
        </Svg>
        <PlotOverlay left={m.left} top={m.top} width={pw} height={ph} accessibilityLabel="Spectre d’amplitude" onHover={setHoverX} />
      </View>
    </View>
  );
}

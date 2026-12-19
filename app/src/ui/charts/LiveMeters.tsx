import React from 'react';
import { View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import { useMeasuredWidth } from '@/src/ui/charts/axes';

/** Live waveform while recording: one [min, max] bar per received chunk (newest on the right). */
export function LiveWaveform({ envelope, height = 72, capacity = 160 }: { envelope: { min: number; max: number }[]; height?: number; capacity?: number }) {
  const { c } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const bw = width / capacity;
  const mid = height / 2;
  const offset = capacity - envelope.length;
  return (
    <View onLayout={onLayout} style={{ width: '100%', height }} accessibilityLabel="Forme d’onde en direct">
      <Svg width={width} height={height}>
        <Line x1={0} x2={width} y1={mid} y2={mid} stroke={c.border} />
        {envelope.map((e, i) => {
          const top = mid - Math.min(1, e.max) * mid;
          const bot = mid - Math.max(-1, e.min) * mid;
          return <Rect key={i} x={(offset + i) * bw} y={top} width={Math.max(1, bw - 0.8)} height={Math.max(1, bot - top)} fill={c.signal} />;
        })}
      </Svg>
    </View>
  );
}

/** Horizontal RMS level meter, -60 .. 0 dBFS, with ticks. */
export function LevelMeter({ dbfs, height = 30 }: { dbfs: number; height?: number }) {
  const { c, fonts } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const lo = -60;
  const v = Math.max(lo, Math.min(0, Number.isFinite(dbfs) ? dbfs : lo));
  const barH = 10;
  const frac = (v - lo) / -lo;
  const color = v > -3 ? c.danger : v > -12 ? c.gold : c.signal;
  const ticks = [-60, -48, -36, -24, -12, -6, 0];
  return (
    <View onLayout={onLayout} style={{ width: '100%', height }} accessibilityLabel={`Niveau ${Math.round(v)} dBFS`}>
      <Svg width={width} height={height}>
        <Rect x={0} y={0} width={width} height={barH} rx={3} fill={c.surfaceAlt} />
        <Rect x={0} y={0} width={Math.max(0, frac * width)} height={barH} rx={3} fill={color} />
        {ticks.map((t) => {
          const xx = ((t - lo) / -lo) * width;
          return (
            <React.Fragment key={t}>
              <Line x1={xx} x2={xx} y1={barH} y2={barH + 4} stroke={c.axis} />
              <SvgText x={Math.min(width - 10, Math.max(8, xx))} y={barH + 15} fontSize={9.5} fill={c.axis} fontFamily={fonts.regular} textAnchor="middle">
                {t}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

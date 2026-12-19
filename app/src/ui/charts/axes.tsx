import React, { useCallback, useState } from 'react';
import { LayoutChangeEvent } from 'react-native';
import { G, Line, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';

export interface Margins { top: number; right: number; bottom: number; left: number }
export const DEFAULT_MARGINS: Margins = { top: 10, right: 12, bottom: 34, left: 50 };

/** "Nice" tick values (1, 2, 5 × 10^k steps) covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (hi === lo) return [lo];
  if (hi < lo) [lo, hi] = [hi, lo];
  const raw = (hi - lo) / Math.max(1, count);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const start = Math.ceil(lo / step - 1e-9) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

/** Number of decimals that makes a tick step readable. */
export function tickDecimals(ticks: number[]): number {
  if (ticks.length < 2) return 0;
  const step = Math.abs(ticks[1] - ticks[0]);
  if (step >= 1) return 0;
  return Math.min(4, Math.ceil(-Math.log10(step)));
}

export function linear(d0: number, d1: number, r0: number, r1: number) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  const f = (v: number) => r0 + (v - d0) * k;
  f.invert = (p: number) => (k === 0 ? d0 : d0 + (p - r0) / k);
  return f as ((v: number) => number) & { invert: (p: number) => number };
}

export function useMeasuredWidth(initial = 320) {
  const [width, setWidth] = useState(initial);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 0) setWidth((prev) => (Math.abs(prev - w) > 1 ? w : prev));
  }, []);
  return { width, onLayout };
}

const fmtTick = (v: number, d: number) => v.toFixed(d).replace('.', ',').replace('-', '−');

/** Gridlines, tick labels and axis titles for a rectangular plot. */
export function Axes({
  width,
  height,
  m = DEFAULT_MARGINS,
  xDomain,
  yDomain,
  xLabel,
  yLabel,
  xTickCount = 6,
  yTickCount = 4,
  xFormat,
  yFormat,
  grid = true,
  frame = true,
}: {
  width: number;
  height: number;
  m?: Margins;
  xDomain: [number, number];
  yDomain: [number, number];
  xLabel?: string;
  yLabel?: string;
  xTickCount?: number;
  yTickCount?: number;
  xFormat?: (v: number) => string;
  yFormat?: (v: number) => string;
  grid?: boolean;
  frame?: boolean;
}) {
  const { c, fonts } = useTheme();
  const pw = width - m.left - m.right;
  const ph = height - m.top - m.bottom;
  const x = linear(xDomain[0], xDomain[1], m.left, m.left + pw);
  const y = linear(yDomain[0], yDomain[1], m.top + ph, m.top);
  const xt = niceTicks(xDomain[0], xDomain[1], Math.max(2, Math.min(xTickCount, Math.floor(pw / 60))));
  const yt = niceTicks(yDomain[0], yDomain[1], yTickCount);
  const xd = tickDecimals(xt);
  const yd = tickDecimals(yt);
  const font = { fontFamily: fonts.regular, fontSize: 10, fill: c.axis };
  return (
    <G>
      {grid &&
        yt.map((v) => <Line key={`gy${v}`} x1={m.left} x2={m.left + pw} y1={y(v)} y2={y(v)} stroke={c.grid} strokeWidth={1} />)}
      {grid &&
        xt.map((v) => <Line key={`gx${v}`} x1={x(v)} x2={x(v)} y1={m.top} y2={m.top + ph} stroke={c.grid} strokeWidth={1} />)}
      {frame && <Rect x={m.left} y={m.top} width={pw} height={ph} fill="none" stroke={c.border} strokeWidth={1} />}
      {xt.map((v) => (
        <G key={`tx${v}`}>
          <Line x1={x(v)} x2={x(v)} y1={m.top + ph} y2={m.top + ph + 4} stroke={c.axis} />
          <SvgText {...font} x={x(v)} y={m.top + ph + 15} textAnchor="middle">
            {xFormat ? xFormat(v) : fmtTick(v, xd)}
          </SvgText>
        </G>
      ))}
      {yt.map((v) => (
        <G key={`ty${v}`}>
          <Line x1={m.left - 4} x2={m.left} y1={y(v)} y2={y(v)} stroke={c.axis} />
          <SvgText {...font} x={m.left - 6} y={y(v) + 3.5} textAnchor="end">
            {yFormat ? yFormat(v) : fmtTick(v, yd)}
          </SvgText>
        </G>
      ))}
      {xLabel ? (
        <SvgText {...font} fontSize={10.5} x={m.left + pw / 2} y={height - 3} textAnchor="middle">
          {xLabel}
        </SvgText>
      ) : null}
      {yLabel ? (
        <SvgText
          {...font}
          fontSize={10.5}
          x={11}
          y={m.top + ph / 2}
          textAnchor="middle"
          transform={`rotate(-90 11 ${m.top + ph / 2})`}>
          {yLabel}
        </SvgText>
      ) : null}
    </G>
  );
}

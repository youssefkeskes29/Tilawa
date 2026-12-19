import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Image as SvgImage, Line, Rect, Text as SvgText } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import { Axes, Margins, linear, useMeasuredWidth } from '@/src/ui/charts/axes';
import { bmpDataUri, colormap } from '@/src/ui/charts/colormap';
import { PlotOverlay } from '@/src/ui/charts/overlay';
import { Readout } from '@/src/ui/charts/readout';
import { fmt } from '@/src/ui/format';

const MAX_COLS = 200;
const MAX_ROWS = 128;

/**
 * Generic time × frequency heatmap of a real row-major matrix data[numX][numY].
 * The matrix is max-pooled to at most 200 × 128 cells and drawn as one bitmap.
 */
export function HeatmapChart({
  data,
  numX,
  numY,
  xDomain,
  yDomain,
  xLabel,
  yLabel,
  valueLabel,
  valueRange,
  yFormat,
  yReadout,
  height = 220,
  label,
}: {
  data: Float32Array;
  numX: number;
  numY: number;
  xDomain: [number, number];
  yDomain: [number, number];
  xLabel: string;
  yLabel: string;
  valueLabel: string;
  /** Colour scale; default: [max − 80, max]. */
  valueRange?: [number, number];
  yFormat?: (v: number) => string;
  /** Readout text for a row index (e.g. its frequency). */
  yReadout?: (j: number) => string;
  height?: number;
  label: string;
}) {
  const { c, fonts } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const m: Margins = { top: 10, right: 54, bottom: 34, left: 50 };
  const pw = Math.max(10, width - m.left - m.right);
  const ph = height - m.top - m.bottom;

  const { uri, lo, hi } = useMemo(() => {
    let max = -Infinity;
    for (let i = 0; i < data.length; i++) if (data[i] > max) max = data[i];
    const range: [number, number] = valueRange ?? [max - 80, max];
    const cols = Math.min(numX, MAX_COLS);
    const rows = Math.min(numY, MAX_ROWS);
    const grid = new Float32Array(cols * rows).fill(-Infinity);
    for (let i = 0; i < numX; i++) {
      const ci = Math.min(cols - 1, Math.floor((i * cols) / numX));
      for (let j = 0; j < numY; j++) {
        const rj = Math.min(rows - 1, Math.floor((j * rows) / numY));
        const v = data[i * numY + j];
        const k = ci * rows + rj;
        if (v > grid[k]) grid[k] = v;
      }
    }
    const span = range[1] - range[0] || 1;
    const img = bmpDataUri(cols, rows, (x, y) => colormap((grid[x * rows + (rows - 1 - y)] - range[0]) / span));
    return { uri: img, lo: range[0], hi: range[1] };
  }, [data, numX, numY, valueRange]);

  const barUri = useMemo(() => bmpDataUri(1, 64, (_x, y) => colormap(1 - y / 63)), []);

  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const xs = linear(m.left, m.left + pw, xDomain[0], xDomain[1]);
  let read: [string, string][] = [['', 'Survolez ou touchez la carte pour lire une valeur']];
  if (hover) {
    const i = Math.min(numX - 1, Math.max(0, Math.floor((hover.x / pw) * numX)));
    const j = Math.min(numY - 1, Math.max(0, Math.floor(((ph - hover.y) / ph) * numY)));
    read = [
      ['t', `${fmt(xs(hover.x + m.left), 3)} s`],
      [yLabel.split(' (')[0], yReadout ? yReadout(j) : String(j)],
      [valueLabel, fmt(data[i * numY + j], 1)],
    ];
  }

  return (
    <View onLayout={onLayout} style={{ width: '100%' }}>
      <Readout items={read} />
      <View style={{ height }}>
        <Svg width={width} height={height} accessibilityLabel={label}>
          <SvgImage x={m.left} y={m.top} width={pw} height={ph} href={uri} preserveAspectRatio="none" />
          <Axes width={width} height={height} m={m} xDomain={xDomain} yDomain={yDomain} xLabel={xLabel} yLabel={yLabel} yFormat={yFormat} grid={false} />
          <SvgImage x={width - m.right + 12} y={m.top} width={10} height={ph} href={barUri} preserveAspectRatio="none" />
          <Rect x={width - m.right + 12} y={m.top} width={10} height={ph} fill="none" stroke={c.border} />
          <SvgText x={width - m.right + 25} y={m.top + 8} fontSize={9.5} fill={c.axis} fontFamily={fonts.regular}>
            {fmt(hi, 0)}
          </SvgText>
          <SvgText x={width - m.right + 25} y={m.top + ph} fontSize={9.5} fill={c.axis} fontFamily={fonts.regular}>
            {fmt(lo, 0)}
          </SvgText>
          {hover && (
            <>
              <Line x1={hover.x + m.left} x2={hover.x + m.left} y1={m.top} y2={m.top + ph} stroke={c.cursor} strokeWidth={1} />
              <Line x1={m.left} x2={m.left + pw} y1={hover.y + m.top} y2={hover.y + m.top} stroke={c.cursor} strokeWidth={1} />
            </>
          )}
        </Svg>
        <PlotOverlay
          left={m.left}
          top={m.top}
          width={pw}
          height={ph}
          accessibilityLabel={label}
          onHover={(px, py) => setHover(px == null ? null : { x: px, y: py ?? ph / 2 })}
        />
      </View>
    </View>
  );
}

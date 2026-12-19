import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import { waveformEnvelope } from '@/src/core/audio';
import type { SilenceRegion } from '@/src/core/contracts';
import { Axes, DEFAULT_MARGINS, linear, useMeasuredWidth } from '@/src/ui/charts/axes';
import { PlotOverlay } from '@/src/ui/charts/overlay';
import { Readout } from '@/src/ui/charts/readout';
import { fmt } from '@/src/ui/format';

export interface TimeRange { start: number; end: number } // seconds

/**
 * Min/max envelope of a real signal (decimated to one bucket per ~2 px).
 * Optional: silence regions shaded, a selected interval, drag-to-select, cursor readout.
 */
export function WaveformChart({
  samples,
  sampleRate,
  height = 160,
  view,
  silenceRegions,
  selection,
  onSelect,
  playhead,
  label = 'Forme d’onde',
}: {
  samples: Float32Array;
  sampleRate: number;
  height?: number;
  /** Visible time range (zoom); defaults to the whole signal. */
  view?: TimeRange;
  silenceRegions?: SilenceRegion[];
  selection?: TimeRange | null;
  onSelect?: (r: TimeRange | null) => void;
  playhead?: number | null;
  label?: string;
}) {
  const { c } = useTheme();
  const { width, onLayout } = useMeasuredWidth();
  const m = DEFAULT_MARGINS;
  const pw = Math.max(10, width - m.left - m.right);
  const ph = height - m.top - m.bottom;
  const duration = samples.length / sampleRate;
  const v0 = view?.start ?? 0;
  const v1 = view?.end ?? duration;

  const x = linear(v0, v1, m.left, m.left + pw);
  const y = linear(-1, 1, m.top + ph, m.top);

  const path = useMemo(() => {
    const s0 = Math.max(0, Math.floor(v0 * sampleRate));
    const s1 = Math.min(samples.length, Math.ceil(v1 * sampleRate));
    const n = s1 - s0;
    if (n <= 1) return '';
    const buckets = Math.max(2, Math.min(Math.floor(pw / 1.5), n));
    const env = waveformEnvelope(samples, buckets, s0, s1);
    const bx = (i: number) => m.left + (i / (buckets - 1)) * pw;
    let d = '';
    for (let i = 0; i < buckets; i++) d += `${i ? 'L' : 'M'}${bx(i).toFixed(1)} ${y(env.max[i]).toFixed(1)}`;
    for (let i = buckets - 1; i >= 0; i--) d += `L${bx(i).toFixed(1)} ${y(Math.min(env.min[i], env.max[i] - 0.004)).toFixed(1)}`;
    return d + 'Z';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples, sampleRate, v0, v1, pw, ph]);

  const [hoverX, setHoverX] = useState<number | null>(null);
  const [dragStart, setDragStart] = useState<number | null>(null);
  const [draft, setDraft] = useState<TimeRange | null>(null);

  const toTime = (px: number) => x.invert(px + m.left);
  const hoverT = hoverX != null ? toTime(hoverX) : null;
  const hoverVal = hoverT != null ? samples[Math.min(samples.length - 1, Math.max(0, Math.round(hoverT * sampleRate)))] : null;
  const shown = draft ?? selection ?? null;

  const clip = (r: TimeRange) => ({ start: Math.max(v0, r.start), end: Math.min(v1, r.end) });

  return (
    <View onLayout={onLayout} style={{ width: '100%' }}>
      <Readout
        items={
          hoverT != null
            ? [
                ['t', `${fmt(hoverT, 3)} s`],
                ['x[n]', fmt(hoverVal ?? 0, 3)],
                ['n', String(Math.round(hoverT * sampleRate))],
              ]
            : shown
              ? [
                  ['sélection', `${fmt(shown.start, 3)} – ${fmt(shown.end, 3)} s`],
                  ['durée', `${fmt((shown.end - shown.start) * 1000, 0)} ms`],
                ]
              : [['', onSelect ? 'Glissez pour sélectionner un intervalle' : 'Survolez ou touchez pour lire la valeur']]
        }
      />
      <View style={{ height }}>
        <Svg width={width} height={height} accessibilityLabel={label}>
          <Rect x={m.left} y={m.top} width={pw} height={ph} fill={c.plotBg} />
          <Axes
            width={width}
            height={height}
            xDomain={[v0, v1]}
            yDomain={[-1, 1]}
            xLabel="temps (s)"
            yLabel="amplitude"
            yTickCount={4}
          />
          {silenceRegions?.map((r, i) => {
            const a = Math.max(v0, r.startS);
            const b = Math.min(v1, r.endS);
            if (b <= a) return null;
            return <Rect key={i} x={x(a)} y={m.top} width={Math.max(1, x(b) - x(a))} height={ph} fill={c.silence} />;
          })}
          {shown && shown.end > shown.start && (
            <Rect x={x(clip(shown).start)} y={m.top} width={Math.max(1, x(clip(shown).end) - x(clip(shown).start))} height={ph} fill={c.selection} />
          )}
          <Line x1={m.left} x2={m.left + pw} y1={y(0)} y2={y(0)} stroke={c.borderStrong} strokeWidth={1} />
          <Path d={path} fill={c.signal} stroke={c.signal} strokeWidth={0.6} />
          {playhead != null && playhead >= v0 && playhead <= v1 && (
            <Line x1={x(playhead)} x2={x(playhead)} y1={m.top} y2={m.top + ph} stroke={c.gold} strokeWidth={1.5} />
          )}
          {hoverX != null && <Line x1={hoverX + m.left} x2={hoverX + m.left} y1={m.top} y2={m.top + ph} stroke={c.cursor} strokeWidth={1} />}
        </Svg>
        <PlotOverlay
          left={m.left}
          top={m.top}
          width={pw}
          height={ph}
          accessibilityLabel={label}
          onHover={(px) => setHoverX(px)}
          onDragStart={(px) => {
            setDragStart(px);
            setDraft(null);
          }}
          onDragMove={(px) => {
            if (!onSelect || dragStart == null) return;
            const a = toTime(Math.min(dragStart, px));
            const b = toTime(Math.max(dragStart, px));
            setDraft({ start: a, end: b });
          }}
          onDragEnd={(px) => {
            if (onSelect) setHoverX(null);
            if (onSelect && dragStart != null) {
              const a = toTime(Math.min(dragStart, px));
              const b = toTime(Math.max(dragStart, px));
              if (b - a > 0.01) onSelect({ start: a, end: b });
            }
            setDragStart(null);
            setDraft(null);
          }}
        />
      </View>
    </View>
  );
}

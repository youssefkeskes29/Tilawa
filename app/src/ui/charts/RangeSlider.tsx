import React, { useMemo, useRef, useState } from 'react';
import { PanResponder, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { clamp } from '@/src/ui/charts/overlay';

/** Two-thumb slider: [lo, hi] within [min, max]. */
export function RangeSlider({
  min,
  max,
  value,
  onChange,
  accessibilityLabel,
}: {
  min: number;
  max: number;
  value: [number, number];
  onChange: (v: [number, number]) => void;
  accessibilityLabel: string;
}) {
  const { c } = useTheme();
  const [w, setW] = useState(300);
  const st = useRef({ w, min, max, value, onChange });
  st.current = { w, min, max, value, onChange };
  const span = max - min || 1;
  const pos = (v: number) => ((v - min) / span) * w;

  const makeResponder = (which: 0 | 1) => {
    let startPx = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const s = st.current;
        startPx = ((s.value[which] - s.min) / (s.max - s.min || 1)) * s.w;
      },
      onPanResponderMove: (_e, g) => {
        const s = st.current;
        const px = clamp(startPx + g.dx, 0, s.w);
        const v = s.min + (px / (s.w || 1)) * (s.max - s.min);
        const gap = (s.max - s.min) * 0.002;
        const next: [number, number] = which === 0 ? [Math.min(v, s.value[1] - gap), s.value[1]] : [s.value[0], Math.max(v, s.value[0] + gap)];
        s.onChange(next);
      },
    });
  };
  const r0 = useMemo(() => makeResponder(0), []);
  const r1 = useMemo(() => makeResponder(1), []);

  const step = span / 50;
  const thumb = (which: 0 | 1, handlers: object) => (
    <View
      {...handlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${accessibilityLabel} : ${which === 0 ? 'début' : 'fin'}`}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const d = e.nativeEvent.actionName === 'increment' ? step : -step;
        const v = clamp(value[which] + d, min, max);
        onChange(which === 0 ? [Math.min(v, value[1]), value[1]] : [value[0], Math.max(v, value[0])]);
      }}
      hitSlop={10}
      style={{
        position: 'absolute',
        left: pos(value[which]) - 11,
        top: 0,
        width: 22,
        height: 22,
        borderRadius: 11,
        backgroundColor: c.surface,
        borderWidth: 2,
        borderColor: c.primary,
        cursor: 'grab',
      } as object}
    />
  );

  return (
    <View style={{ height: 44, justifyContent: 'center', paddingHorizontal: 11 }}>
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 22, justifyContent: 'center' }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surfaceAlt }} />
        <View style={{ position: 'absolute', left: pos(value[0]), width: Math.max(2, pos(value[1]) - pos(value[0])), height: 4, borderRadius: 2, backgroundColor: c.gold }} />
        {thumb(0, r0.panHandlers)}
        {thumb(1, r1.panHandlers)}
      </View>
    </View>
  );
}

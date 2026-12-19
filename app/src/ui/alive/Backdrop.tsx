import React, { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import { StarPattern } from '@/src/ui/components/ornament';

function Mote({ x, y, size, delay, color }: { x: number; y: number; size: number; delay: number; color: string }) {
  const o = useSharedValue(0.15);
  useEffect(() => {
    o.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(0.9, { duration: 2400 }), withTiming(0.15, { duration: 2600 })), -1, false, undefined, ReduceMotion.System),
    );
  }, [o, delay]);
  const st = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      style={[{ position: 'absolute', left: x, top: y, width: size, height: size, borderRadius: size / 2, backgroundColor: color }, st]}
    />
  );
}

export function Backdrop() {
  const { c, scheme } = useTheme();
  const { width, height } = useWindowDimensions();
  const rot = useSharedValue(0);
  useEffect(() => {
    rot.value = withRepeat(withTiming(360, { duration: 600000, easing: Easing.linear }), -1, false, undefined, ReduceMotion.System);
  }, [rot]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${rot.value}deg` }] }));
  const side = Math.hypot(width, height) * 1.1;
  const motes = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        x: ((i * 97) % 100) / 100 * width,
        y: ((i * 61 + 13) % 100) / 100 * height,
        size: 1.5 + ((i * 7) % 3),
        delay: (i * 380) % 4000,
      })),
    [width, height],
  );
  const dark = scheme === 'dark';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, overflow: 'hidden' }]}>
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="sky" cx="50%" cy="18%" r="85%">
            <Stop offset="0" stopColor={dark ? '#0B3628' : '#FBF4E2'} />
            <Stop offset="0.5" stopColor={dark ? '#05201A' : '#F1E7CF'} />
            <Stop offset="1" stopColor={dark ? '#020D0A' : '#E4D5B2'} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#sky)" />
      </Svg>
      <Animated.View style={[{ position: 'absolute', width: side, height: side, left: (width - side) / 2, top: (height - side) / 2 }, spin]}>
        <StarPattern color={c.gold} opacity={dark ? 0.09 : 0.1} cell={112} />
      </Animated.View>
      {motes.map((m, i) => (
        <Mote key={i} {...m} color={c.foil} />
      ))}
    </View>
  );
}

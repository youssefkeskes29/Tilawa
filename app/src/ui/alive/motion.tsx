import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleProp, Text, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useTheme } from '@/hooks/use-theme';
import { fx } from '@/src/ui/alive/fx';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Staggered list entrance, capped at ten steps. */
export function Reveal({ i = 0, children, style }: { i?: number; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(i, 10) * 55)
        .duration(620)
        .easing(Easing.out(Easing.exp))
        .reduceMotion(ReduceMotion.System)}
      style={style}>
      {children}
    </Animated.View>
  );
}

/** Record button; the rings follow the input level. */
export function MicRing({
  recording,
  dbfs = -90,
  onPress,
  disabled,
  size = 96,
}: {
  recording: boolean;
  dbfs?: number;
  onPress: () => void;
  disabled?: boolean;
  size?: number;
}) {
  const { c } = useTheme();
  const reduce = useReducedMotion();
  const breath = useSharedValue(0);
  const level = useSharedValue(0);

  useEffect(() => {
    if (reduce) return;
    breath.value = withRepeat(withSequence(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.sin) })), -1);
  }, [breath, reduce]);

  useEffect(() => {
    const v = recording ? Math.max(0, Math.min(1, (dbfs + 55) / 50)) : 0;
    level.value = withSpring(v, { damping: 14, stiffness: 180, mass: 0.6 });
  }, [dbfs, recording, level]);

  const halo1 = useAnimatedStyle(() => ({
    transform: [{ scale: 1.12 + breath.value * 0.08 + level.value * 0.55 }],
    opacity: 0.55 - breath.value * 0.2 + level.value * 0.3,
  }));
  const halo2 = useAnimatedStyle(() => ({
    transform: [{ scale: 1.32 + breath.value * 0.14 + level.value * 0.9 }],
    opacity: 0.28 - breath.value * 0.12 + level.value * 0.25,
  }));

  const ink = recording ? c.danger : c.primary;
  const ring = (st: object, w: number) => (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: w, borderColor: ink }, st]}
    />
  );

  return (
    <View style={{ width: size * 2.2, height: size * 2.2, alignItems: 'center', justifyContent: 'center' }}>
      {ring(halo2, 1)}
      {ring(halo1, 1.5)}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={recording ? 'Arrêter l’enregistrement' : 'Commencer l’enregistrement'}
        {...fx('magnetic')}
        style={({ pressed }) => ({
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: ink,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          boxShadow: `0 18px 40px -16px ${ink}, 0 0 0 6px ${recording ? c.dangerSoft : c.primarySoft}`,
        })}>
        <Ionicons name={recording ? 'stop' : 'mic'} size={size * 0.36} color={c.onPrimary} />
      </Pressable>
    </View>
  );
}

/** Live envelope, newest samples on the right. */
export function LiveRibbon({ envelope, height = 88, capacity = 120 }: { envelope: { min: number; max: number }[]; height?: number; capacity?: number }) {
  const { c } = useTheme();
  const [w, setW] = useState(0);
  const d = useMemo(() => {
    if (!w) return '';
    const data = envelope.slice(-capacity);
    const step = w / capacity;
    const off = capacity - data.length;
    const mid = height / 2;
    let top = '';
    let bot = '';
    data.forEach((e, i) => {
      const a = Math.min(1, Math.max(Math.abs(e.max), Math.abs(e.min)) * 1.6);
      const x = (off + i) * step;
      const y = Math.max(0.8, a * (mid - 2));
      top += `${i ? 'L' : 'M'}${x.toFixed(1)},${(mid - y).toFixed(1)}`;
      bot = `L${x.toFixed(1)},${(mid + y).toFixed(1)}` + bot;
    });
    return data.length ? `${top}${bot}Z` : '';
  }, [envelope, w, height, capacity]);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ width: '100%', height }} accessibilityLabel="Forme d’onde en direct">
      {w ? (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="ribbon" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={c.gold} stopOpacity={0} />
              <Stop offset="0.55" stopColor={c.gold} stopOpacity={0.55} />
              <Stop offset="1" stopColor={c.foil} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Path d={`M0,${height / 2} L${w},${height / 2}`} stroke={c.border} strokeWidth={1} />
          {d ? <Path d={d} fill="url(#ribbon)" /> : null}
        </Svg>
      ) : null}
    </View>
  );
}

/** Animated score ring, value in 0..1. */
export function ScoreRing({ value, size = 168, label }: { value: number; size?: number; label?: string }) {
  const { c, fonts } = useTheme();
  const reduce = useReducedMotion();
  const v = Math.max(0, Math.min(1, value));
  const sw = 3;
  const r = size / 2 - sw - 6;
  const C = 2 * Math.PI * r;
  const p = useSharedValue(reduce ? v : 0);
  const [shown, setShown] = useState(reduce ? v : 0);
  const tone = v >= 0.9 ? c.success : v >= 0.5 ? c.gold : c.danger;

  useEffect(() => {
    if (reduce) {
      p.value = v;
      setShown(v);
      return;
    }
    p.value = withTiming(v, { duration: 1500, easing: Easing.out(Easing.cubic) });
    const t0 = Date.now();
    let raf = 0;
    const tick = () => {
      const k = Math.min(1, (Date.now() - t0) / 1500);
      setShown(v * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v, reduce, p]);

  const props = useAnimatedProps(() => ({ strokeDashoffset: C * (1 - p.value) }));
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2 - Math.PI / 2;
    const r1 = size / 2 - 2;
    const r2 = r1 - (i % 6 === 0 ? 5 : 2.5);
    return `M${size / 2 + Math.cos(a) * r1},${size / 2 + Math.sin(a) * r1}L${size / 2 + Math.cos(a) * r2},${size / 2 + Math.sin(a) * r2}`;
  }).join('');

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={`${Math.round(v * 100)} % ${label ?? ''}`}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Path d={ticks} stroke={c.borderStrong} strokeWidth={1} />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.border} strokeWidth={sw} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tone}
          strokeWidth={sw}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${C} ${C}`}
          animatedProps={props}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={{ fontFamily: fonts.displayBold, fontSize: size * 0.3, lineHeight: size * 0.36, color: c.text, fontVariant: ['tabular-nums'] }}>
        {Math.round(shown * 100)}
        <Text style={{ fontSize: size * 0.13, color: c.textMuted }}> %</Text>
      </Text>
      {label ? <Text style={{ fontFamily: fonts.regular, fontSize: 12.5, color: c.textMuted, marginTop: -2 }}>{label}</Text> : null}
    </View>
  );
}

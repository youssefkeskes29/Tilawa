import React from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Defs, Path, Pattern, Rect, Polygon } from 'react-native-svg';

/** Tiled khatam (eight-pointed star) lattice. */
export function StarPattern({ color, opacity = 0.18, cell = 56 }: { color: string; opacity?: number; cell?: number }) {
  const h = cell / 2;
  const r = cell * 0.36;
  const sq = `M${h - r},${h - r} L${h + r},${h - r} L${h + r},${h + r} L${h - r},${h + r} Z`;
  const dia = `M${h},${h - r * 1.41} L${h + r * 1.41},${h} L${h},${h + r * 1.41} L${h - r * 1.41},${h} Z`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="khatam" width={cell} height={cell} patternUnits="userSpaceOnUse">
            <Path d={sq} stroke={color} strokeWidth={1} fill="none" />
            <Path d={dia} stroke={color} strokeWidth={1} fill="none" />
            <Path d={`M0,0 L${h - r},${h - r} M${cell},0 L${h + r},${h - r} M0,${cell} L${h - r},${h + r} M${cell},${cell} L${h + r},${h + r}`} stroke={color} strokeWidth={1} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#khatam)" />
      </Svg>
    </View>
  );
}

export function StarBadge({
  size = 44,
  fill,
  stroke,
  children,
  style,
}: {
  size?: number;
  fill: string;
  stroke: string;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const s = size;
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? s / 2 - 1 : s / 2 - 1 - s * 0.1;
    return `${s / 2 + Math.cos(a) * rad},${s / 2 + Math.sin(a) * rad}`;
  }).join(' ');
  return (
    <View style={[{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Svg width={s} height={s} style={StyleSheet.absoluteFill}>
        <Polygon points={pts} fill={fill} stroke={stroke} strokeWidth={1.2} strokeLinejoin="round" />
      </Svg>
      {children}
    </View>
  );
}

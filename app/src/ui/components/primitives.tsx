import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextProps,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';

import Animated, { Easing, FadeIn, ReduceMotion } from 'react-native-reanimated';

import { MaxContentWidth, Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fx } from '@/src/ui/alive/fx';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];


type Variant = 'display' | 'title' | 'h2' | 'h3' | 'body' | 'muted' | 'small' | 'label' | 'mono' | 'monoSmall';

export function T({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const { c, fonts } = useTheme();
  const base: Record<Variant, TextStyle> = {
    display: { fontFamily: fonts.displayBold, fontSize: 44, lineHeight: 52, letterSpacing: 0.3, color: c.text },
    title: { fontFamily: fonts.displayBold, fontSize: 26, lineHeight: 34, color: c.text },
    h2: { fontFamily: fonts.displayBold, fontSize: 22, lineHeight: 29, color: c.text },
    h3: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: c.text },
    body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: c.text },
    muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: c.textMuted },
    small: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17, color: c.textMuted },
    label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, color: c.textMuted },
    mono: { fontFamily: fonts.mono, fontSize: 13.5, lineHeight: 19, color: c.text },
    monoSmall: { fontFamily: fonts.mono, fontSize: 11.5, lineHeight: 15, color: c.textMuted },
  };
  return <Text {...rest} style={[base[variant], style]} />;
}

export function ArabicText({ style, size = 26, ...rest }: TextProps & { size?: number }) {
  const { c, fonts } = useTheme();
  return (
    <Text
      {...rest}
      style={[
        {
          fontFamily: fonts.quran,
          fontSize: size,
          lineHeight: size * 1.9,
          color: c.text,
          writingDirection: 'rtl',
          textAlign: 'right',
        },
        style,
      ]}
    />
  );
}


export function Screen({
  children,
  maxWidth = MaxContentWidth,
  scroll = true,
  contentStyle,
}: {
  children: React.ReactNode;
  maxWidth?: number;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const inner = (
    <Animated.View
      entering={FadeIn.duration(480).easing(Easing.out(Easing.quad)).reduceMotion(ReduceMotion.System)}
      style={[{ width: '100%', maxWidth, alignSelf: 'center', padding: Space.lg, gap: Space.lg }, contentStyle]}>
      {children}
    </Animated.View>
  );
  if (!scroll) return <View style={{ flex: 1, backgroundColor: 'transparent' }}>{inner}</View>;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ paddingBottom: Space.xxl }}>
      {inner}
    </ScrollView>
  );
}

export function Row({ children, style, gap = Space.sm, wrap }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number; wrap?: boolean }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }, style]}>{children}</View>;
}

export function Panel({ children, style, tone = 'surface' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; tone?: 'surface' | 'alt' | 'open' }) {
  const { c } = useTheme();
  if (tone === 'open') {
    return (
      <View style={[{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, paddingTop: Space.lg, paddingBottom: Space.md, gap: Space.md }, style]}>
        {children}
      </View>
    );
  }
  return (
    <View
      style={[
        {
          backgroundColor: tone === 'alt' ? c.surfaceAlt : c.surface,
          borderColor: c.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: Radius.lg,
          padding: Space.xl,
          gap: Space.md,
        } as ViewStyle,
        style,
      ]}>
      {children}
    </View>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  disabled,
  loading,
  accessibilityLabel,
  size = 'md',
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}) {
  const { c, fonts } = useTheme();
  const palette = {
    primary: { bg: c.primary, bgP: c.primaryPressed, fg: c.onPrimary, border: c.primary },
    secondary: { bg: 'transparent', bgP: c.goldSoft, fg: c.text, border: c.borderStrong },
    ghost: { bg: 'transparent', bgP: c.surfaceAlt, fg: c.primary, border: 'transparent' },
    danger: { bg: c.surface, bgP: c.dangerSoft, fg: c.danger, border: c.danger },
  }[variant];
  const h = size === 'sm' ? 36 : 44;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!(disabled || loading) }}
      {...(variant === 'ghost' ? {} : fx('magnetic', ...(variant === 'primary' ? (['foil'] as const) : [])))}
      style={({ pressed }) => [
        {
          minHeight: h,
          paddingHorizontal: size === 'sm' ? 16 : 22,
          borderRadius: Radius.pill,
          backgroundColor: pressed ? palette.bgP : palette.bg,
          borderWidth: 1,
          borderColor: palette.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.4 : 1,
          boxShadow: variant === 'primary' ? `0 10px 24px -14px ${c.gold}` : undefined,
        } as ViewStyle,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={palette.fg} />
      ) : icon ? (
        <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={palette.fg} />
      ) : null}
      <Text style={{ color: palette.fg, fontFamily: fonts.medium, fontSize: size === 'sm' ? 13.5 : 15, letterSpacing: 0.2 }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  disabled,
}: {
  icon: IconName;
  onPress?: () => void;
  accessibilityLabel: string;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      {...fx('magnetic')}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? c.goldSoft : 'transparent',
        opacity: disabled ? 0.35 : 1,
      })}>
      <Ionicons name={icon} size={20} color={c.text} />
    </Pressable>
  );
}

export function Segmented<V extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  const { c, fonts } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <T variant="label">{label}</T>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
        style={{ flexDirection: 'row', gap: 2, padding: 3, borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong, borderRadius: Radius.pill, alignSelf: 'flex-start' }}>
        {options.map((o, i) => {
          const sel = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              accessibilityLabel={`${label} : ${o.label}`}
              style={{
                minHeight: 36,
                minWidth: 44,
                paddingHorizontal: 10,
                justifyContent: 'center',
                alignItems: 'center',
                borderRadius: Radius.pill,
                backgroundColor: sel ? c.primary : 'transparent',
              }}>
              <Text style={{ color: sel ? c.onPrimary : c.textMuted, fontFamily: sel ? fonts.semibold : fonts.regular, fontSize: 13 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}


export function Section({
  number,
  title,
  subtitle,
  children,
  initiallyOpen = false,
}: {
  number?: number;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  initiallyOpen?: boolean;
}) {
  const { c, fonts } = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: Radius.lg, backgroundColor: c.surface, overflow: 'hidden' }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${open ? 'replier' : 'déplier'}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: Space.md,
          paddingHorizontal: Space.lg,
          paddingVertical: Space.md,
          minHeight: 56,
          backgroundColor: pressed ? c.surfaceAlt : 'transparent',
        })}>
        {number != null && (
          <Text style={{ fontFamily: fonts.displayBold, color: c.gold, fontSize: 22, width: 26, textAlign: 'center' }}>{number}</Text>
        )}
        <View style={{ flex: 1 }}>
          <T variant="h2">{title}</T>
          {subtitle ? <T variant="small">{subtitle}</T> : null}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.gold} />
      </Pressable>
      {open && <View style={{ paddingHorizontal: Space.lg, paddingBottom: Space.lg, gap: Space.md }}>{children}</View>}
    </View>
  );
}

export function Theory({ children, title = 'Théorie' }: { children: React.ReactNode; title?: string }) {
  const { c, fonts } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderLeftWidth: 2, borderLeftColor: c.gold, paddingLeft: Space.md }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${open ? 'masquer' : 'afficher'}`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 }}>
        <Ionicons name={open ? 'remove' : 'add'} size={16} color={c.gold} />
        <Text style={{ fontFamily: fonts.medium, color: c.gold, fontSize: 14 }}>{title}</Text>
      </Pressable>
      {open && <View style={{ gap: Space.sm, paddingBottom: Space.sm }}>{children}</View>}
    </View>
  );
}

export function Formula({ expr, symbols }: { expr: string; symbols?: [string, string][] }) {
  const { c, fonts } = useTheme();
  return (
    <View style={{ backgroundColor: c.surfaceAlt, borderRadius: Radius.md, padding: Space.md, gap: 6 }}>
      <Text style={{ fontFamily: fonts.mono, fontSize: 15, color: c.text }} selectable>
        {expr}
      </Text>
      {symbols?.map(([s, d]) => (
        <Text key={s} style={{ fontSize: 13, lineHeight: 18, color: c.textMuted, fontFamily: fonts.regular }}>
          <Text style={{ fontFamily: fonts.mono, color: c.text }}>{s}</Text>
          {'  '}
          {d}
        </Text>
      ))}
    </View>
  );
}


export function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  const { c } = useTheme();
  return (
    <View>
      {rows.map(([k, v], i) => (
        <View
          key={k}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            gap: Space.md,
            paddingVertical: 7,
            borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: c.border,
          }}>
          <T variant="muted" style={{ flexShrink: 1 }}>
            {k}
          </T>
          {typeof v === 'string' || typeof v === 'number' ? (
            <T variant="mono" style={{ textAlign: 'right', flexShrink: 1 }}>
              {v}
            </T>
          ) : (
            v
          )}
        </View>
      ))}
    </View>
  );
}

/** `rtlColumns` use the Arabic font. */
export function Table({
  columns,
  rows,
  rtlColumns = [],
  rowTone,
}: {
  columns: string[];
  rows: (string | number)[][];
  rtlColumns?: number[];
  rowTone?: (i: number) => 'success' | 'danger' | 'warning' | undefined;
}) {
  const { c, fonts } = useTheme();
  const toneColor = (t?: string) => (t === 'success' ? c.success : t === 'danger' ? c.danger : t === 'warning' ? c.warning : c.text);
  return (
    <ScrollView horizontal contentContainerStyle={{ minWidth: '100%' }}>
      <View style={{ minWidth: '100%', borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, borderRadius: Radius.md, overflow: 'hidden' }}>
        <View style={{ flexDirection: 'row', backgroundColor: c.surfaceAlt }}>
          {columns.map((col) => (
            <View key={col} style={{ flex: 1, minWidth: 90, paddingHorizontal: 10, paddingVertical: 8 }}>
              <T variant="label">{col}</T>
            </View>
          ))}
        </View>
        {rows.map((r, i) => {
          const tone = rowTone?.(i);
          return (
            <View key={i} style={{ flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border }}>
              {r.map((cell, j) => {
                const rtl = rtlColumns.includes(j);
                return (
                  <View key={j} style={{ flex: 1, minWidth: 90, paddingHorizontal: 10, paddingVertical: rtl ? 2 : 8, justifyContent: 'center' }}>
                    <Text
                      style={
                        rtl
                          ? { fontFamily: fonts.quran, fontSize: 20, lineHeight: 36, writingDirection: 'rtl', textAlign: 'right', color: c.text }
                          : { fontFamily: fonts.mono, fontSize: 13, color: j === r.length - 1 ? toneColor(tone) : c.text }
                      }>
                      {String(cell)}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'danger' | 'warning' | 'gold' }) {
  const { c, fonts } = useTheme();
  const color = tone === 'success' ? c.success : tone === 'danger' ? c.danger : tone === 'warning' ? c.warning : tone === 'gold' ? c.gold : c.text;
  return (
    <View style={{ minWidth: 96, flexGrow: 1, gap: 2, paddingVertical: 4 }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 22, color }}>{value}</Text>
      <T variant="small">{label}</T>
    </View>
  );
}

export function Notice({
  tone = 'info',
  title,
  children,
  icon,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success';
  title?: string;
  children?: React.ReactNode;
  icon?: IconName;
}) {
  const { c } = useTheme();
  const p = {
    info: { bg: c.surfaceAlt, fg: c.textMuted, icon: 'information-circle-outline' as IconName },
    warning: { bg: c.warningSoft, fg: c.warning, icon: 'warning-outline' as IconName },
    danger: { bg: c.dangerSoft, fg: c.danger, icon: 'alert-circle-outline' as IconName },
    success: { bg: c.successSoft, fg: c.success, icon: 'checkmark-circle-outline' as IconName },
  }[tone];
  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={{ flexDirection: 'row', gap: Space.sm, backgroundColor: p.bg, borderRadius: Radius.md, padding: Space.md }}>
      <Ionicons name={icon ?? p.icon} size={18} color={p.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <T variant="h3" style={{ color: tone === 'info' ? c.text : p.fg }}>{title}</T> : null}
        {typeof children === 'string' ? <T variant="muted">{children}</T> : children}
      </View>
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  const { c } = useTheme();
  return (
    <Row style={{ paddingVertical: Space.lg, justifyContent: 'center' }}>
      <ActivityIndicator color={c.primary} />
      <T variant="muted">{label}</T>
    </Row>
  );
}

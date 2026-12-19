import { StarBadge } from '@/src/ui/components/ornament';
import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { normalizeArabic } from '@/src/core/alignment';
import type { SurahInfo } from '@/src/core/contracts';
import { fx } from '@/src/ui/alive/fx';
import { ArabicText, T } from '@/src/ui/components/primitives';

const latinKey = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

function arabicKey(s: string) {
  try {
    return normalizeArabic(s).replace(/\s+/g, '');
  } catch {
    return s.replace(/[ً-ٰٟۖ-ۭ\s]/g, '');
  }
}

/** Filter surahs by number, Latin name (accents and « al- » ignored) or Arabic name. */
export function useSurahSearch(surahs: SurahInfo[], q: string) {
  const keyed = useMemo(() => surahs.map((s) => ({ s, latin: latinKey(s.nameEn), ar: arabicKey(s.nameAr) })), [surahs]);
  return useMemo(() => {
    const query = q.trim();
    if (!query) return surahs;
    if (/^\d+$/.test(query)) {
      const n = Number(query);
      return keyed.filter((k) => k.s.number === n || String(k.s.number).startsWith(query)).map((k) => k.s);
    }
    if (/[؀-ۿ]/.test(query)) {
      const a = arabicKey(query);
      return keyed.filter((k) => k.ar.includes(a)).map((k) => k.s);
    }
    const l = latinKey(query);
    return keyed.filter((k) => k.latin.includes(l) || k.latin.replace(/^(al|an|ar|as|at|ad|az)/, '').includes(l)).map((k) => k.s);
  }, [q, keyed, surahs]);
}

export function DiamondNumber({ n, size = 44, filled }: { n: number; size?: number; filled?: boolean }) {
  const { c, fonts } = useTheme();
  return (
    <StarBadge size={size} fill={filled ? c.gold : 'transparent'} stroke={c.gold}>
      <T style={{ fontFamily: fonts.display, fontSize: size * (n > 99 ? 0.3 : 0.36), color: filled ? c.onPrimary : c.text }}>{n}</T>
    </StarBadge>
  );
}

export function SurahCard({ s, onPress }: { s: SurahInfo; onPress?: () => void }) {
  const { c, fonts } = useTheme();
  return (
    <Pressable
      onPress={onPress ?? (() => router.push({ pathname: '/surah/[surah]', params: { surah: String(s.number) } }))}
      accessibilityRole="button"
      accessibilityLabel={`Sourate ${s.number}, ${s.nameEn}, ${s.ayahCount} versets`}
      {...fx('tilt', 'foil')}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.md,
        paddingHorizontal: Space.md,
        minHeight: 72,
        borderRadius: Radius.lg,
        backgroundColor: pressed ? c.goldSoft : hovered ? c.surface : 'transparent',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: hovered ? c.borderStrong : 'transparent',
      })}>
      <DiamondNumber n={s.number} filled={false} />
      <View style={{ flex: 1 }}>
        <T numberOfLines={1} style={{ fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: c.text }}>
          {s.nameEn}
        </T>
        <T variant="small" style={{ color: c.gold }}>
          {s.ayahCount} versets
        </T>
      </View>
      <ArabicText size={27} style={{ lineHeight: 48, color: c.gold }}>
        {s.nameAr}
      </ArabicText>
    </Pressable>
  );
}

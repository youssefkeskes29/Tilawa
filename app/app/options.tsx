import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { QuranSize, ThemeMode, usePreferences } from '@/src/state/preferences';
import { IconName, Panel, Screen, T } from '@/src/ui/components/primitives';
import { VerseFrame } from '@/src/ui/components/verse';

const THEMES: { value: ThemeMode; label: string; icon: IconName }[] = [
  { value: 'system', label: 'Système', icon: 'contrast-outline' },
  { value: 'light', label: 'Clair', icon: 'sunny-outline' },
  { value: 'dark', label: 'Sombre', icon: 'moon-outline' },
];

const SIZES: { value: QuranSize; label: string }[] = [
  { value: 'normal', label: 'Normale' },
  { value: 'large', label: 'Grande' },
  { value: 'xlarge', label: 'Très grande' },
];

export default function Options() {
  const { c, fonts, quranScale } = useTheme();
  const { themeMode, setThemeMode, quranSize, setQuranSize } = usePreferences();

  return (
    <Screen maxWidth={640}>
      <View style={{ gap: Space.sm }}>
        <T variant="h2">Apparence</T>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: Space.sm }}>
          {THEMES.map((t) => {
            const sel = t.value === themeMode;
            return (
              <Pressable
                key={t.value}
                onPress={() => setThemeMode(t.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: sel }}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 76,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  borderRadius: Radius.md,
                  borderWidth: sel ? 2 : 1,
                  borderColor: sel ? c.primary : c.border,
                  backgroundColor: pressed ? c.surfaceAlt : c.surface,
                })}>
                <Ionicons name={t.icon} size={22} color={sel ? c.primary : c.textMuted} />
                <T variant="h3" style={{ color: sel ? c.primary : c.text }}>
                  {t.label}
                </T>
              </Pressable>
            );
          })}
        </View>
        <T variant="small">« Système » suit le réglage clair ou sombre de votre appareil.</T>
      </View>

      <View style={{ gap: Space.sm }}>
        <T variant="h2">Taille du texte coranique</T>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: Space.sm }}>
          {SIZES.map((s, i) => {
            const sel = s.value === quranSize;
            return (
              <Pressable
                key={s.value}
                onPress={() => setQuranSize(s.value)}
                accessibilityRole="radio"
                accessibilityState={{ selected: sel }}
                accessibilityLabel={s.label}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 64,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: Radius.md,
                  borderWidth: sel ? 2 : 1,
                  borderColor: sel ? c.primary : c.border,
                  backgroundColor: pressed ? c.surfaceAlt : c.surface,
                })}>
                <T style={{ fontFamily: fonts.display, fontSize: 16 + i * 4, color: sel ? c.primary : c.text }}>Aa</T>
                <T variant="small">{s.label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Panel>
        <T variant="small">Aperçu ({Math.round(quranScale * 100)} %)</T>
        <VerseFrame verse={{ surah: 1, ayah: 2, text: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', textClean: '' }} size={28} />
      </Panel>

      <Pressable onPress={() => router.push('/about')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center' }}>
        <T variant="muted" style={{ textDecorationLine: 'underline' }}>
          À propos, sources et confidentialité
        </T>
      </Pressable>
    </Screen>
  );
}

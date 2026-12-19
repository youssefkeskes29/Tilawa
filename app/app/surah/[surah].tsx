import { router, Stack, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { MaxContentWidth, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Verse } from '@/src/core/contracts';
import { useQuran } from '@/src/state/quran';
import { fx } from '@/src/ui/alive/fx';
import { Reveal } from '@/src/ui/alive/motion';
import { DiamondNumber } from '@/src/ui/components/surah';
import { ArabicText, Button, Loading, Notice, Row, T } from '@/src/ui/components/primitives';

export default function AyahList() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ surah: string }>();
  const n = Number(params.surah);
  const { index, error } = useQuran();

  if (error) return <Notice tone="danger" title="Texte indisponible">{error}</Notice>;
  if (!index) return <Loading label="Chargement du texte…" />;
  const surah = index.getSurah(n);
  if (!surah) {
    return (
      <View style={{ flex: 1, backgroundColor: 'transparent', padding: Space.lg }}>
        <Notice tone="warning" title="Sourate introuvable">{`Aucune sourate numéro ${params.surah}.`}</Notice>
      </View>
    );
  }
  const ayahs = index.getAyahs(n);
  const goSurah = (k: number) => router.replace({ pathname: '/surah/[surah]', params: { surah: String(k) } });

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <Stack.Screen options={{ title: `${surah.number}. ${surah.nameEn}` }} />
      <FlatList
        data={ayahs}
        keyExtractor={(v) => String(v.ayah)}
        initialNumToRender={12}
        contentContainerStyle={{ width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Space.lg, paddingBottom: Space.xxl }}
        ListHeaderComponent={
          <View style={{ paddingVertical: Space.lg, gap: 4, alignItems: 'center' }}>
            <ArabicText size={64} style={{ textAlign: 'center', color: c.gold, lineHeight: 120 }} {...fx('foiltext')}>
              {surah.nameAr}
            </ArabicText>
            <T variant="muted">
              Sourate {surah.number}, {surah.nameEn}, {surah.ayahCount} versets
            </T>
            {surah.ayahCount > 1 && (
              <Button
                title="Réciter toute la sourate"
                icon="mic-outline"
                style={{ marginTop: Space.sm }}
                onPress={() =>
                  router.push({ pathname: '/recite/[surah]/[ayah]', params: { surah: String(n), ayah: '1', to: String(surah.ayahCount) } })
                }
              />
            )}
            <T variant="small" style={{ marginTop: Space.xs }}>
              Ou touchez un verset pour commencer à partir de lui.
            </T>
          </View>
        }
        renderItem={({ item, index: i }) => (
          <Reveal i={i < 10 ? i : 0}>
            <AyahRow v={item} />
          </Reveal>
        )}
        ListFooterComponent={
          <Row style={{ justifyContent: 'space-between', paddingTop: Space.lg }}>
            <Button
              title="Sourate précédente"
              icon="chevron-back"
              variant="secondary"
              size="sm"
              disabled={n <= 1}
              onPress={() => goSurah(n - 1)}
            />
            <Button
              title="Sourate suivante"
              icon="chevron-forward"
              variant="secondary"
              size="sm"
              disabled={n >= 114}
              onPress={() => goSurah(n + 1)}
            />
          </Row>
        }
      />
    </View>
  );
}

function AyahRow({ v }: { v: Verse }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recite/[surah]/[ayah]', params: { surah: String(v.surah), ayah: String(v.ayah) } })}
      accessibilityRole="button"
      accessibilityLabel={`Verset ${v.ayah}, réciter`}
      {...fx('foil')}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.row,
        { borderColor: c.border, backgroundColor: pressed ? c.goldSoft : hovered ? c.surface : 'transparent' },
      ]}>
      <View style={{ marginTop: 6 }}>
        <DiamondNumber n={v.ayah} size={34} />
      </View>
      <ArabicText size={26} style={{ flex: 1 }}>
        {v.text}
      </ArabicText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Space.lg, paddingVertical: Space.md, paddingHorizontal: Space.md, borderRadius: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});

import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { FlatList, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useQuran } from '@/src/state/quran';
import { Button, Loading, Notice, T } from '@/src/ui/components/primitives';
import { Reveal } from '@/src/ui/alive/motion';
import { SurahCard, useSurahSearch } from '@/src/ui/components/surah';

export default function SurahList() {
  const { c, fonts } = useTheme();
  const { index, error, reload } = useQuran();
  const [q, setQ] = useState('');

  const { width } = useWindowDimensions();
  const cols = width >= 980 ? 3 : width >= 640 ? 2 : 1;
  const filtered = useSurahSearch(index?.surahs ?? [], q);

  if (error) {
    return (
      <View style={{ flex: 1, backgroundColor: 'transparent', padding: Space.lg, gap: Space.md }}>
        <Notice tone="danger" title="Le texte du Coran n’a pas pu être chargé">
          {error}
        </Notice>
        <Button title="Réessayer" onPress={reload} icon="refresh" />
      </View>
    );
  }
  if (!index) return <Loading label="Chargement du texte…" />;

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center', paddingHorizontal: Space.lg, paddingTop: Space.sm, paddingBottom: Space.sm }}>
        <View style={[styles.search, { borderColor: c.borderStrong, backgroundColor: c.surface }]}>
          <Ionicons name="search" size={18} color={c.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Numéro, nom latin ou arabe"
            placeholderTextColor={c.textMuted}
            accessibilityLabel="Rechercher une sourate par numéro, nom latin ou nom arabe"
            autoCorrect={false}
            autoCapitalize="none"
            style={{ flex: 1, minHeight: 50, color: c.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object}
          />
          {q ? <Ionicons name="close-circle" size={18} color={c.textFaint} onPress={() => setQ('')} accessibilityLabel="Effacer la recherche" /> : null}
        </View>
        <T variant="small" style={{ marginTop: 6 }}>
          {filtered.length} sourate{filtered.length > 1 ? 's' : ''}
        </T>
      </View>
      <FlatList
        key={cols}
        data={filtered}
        numColumns={cols}
        keyExtractor={(s) => String(s.number)}
        renderItem={({ item, index: i }) => (
          <Reveal i={i < 18 ? i : 0} style={{ flex: 1 }}>
            <SurahCard s={item} />
          </Reveal>
        )}
        columnWrapperStyle={cols > 1 ? { gap: Space.sm } : undefined}
        ItemSeparatorComponent={() => <View style={{ height: Space.sm }} />}
        contentContainerStyle={{ width: '100%', maxWidth: 1100, alignSelf: 'center', paddingHorizontal: Space.lg, paddingBottom: Space.xxl }}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={20}
        ListEmptyComponent={<T variant="muted">Aucune sourate ne correspond à « {q} ».</T>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: Space.sm, borderWidth: 1, borderRadius: 999, paddingHorizontal: Space.lg },
});

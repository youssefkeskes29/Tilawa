import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, type PressableStateCallbackType, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Space } from '@/constants/theme';
import { useLayout, useTheme } from '@/hooks/use-theme';
import type { QuranIndex, RecitationSession } from '@/src/core/contracts';
import { usePreferences } from '@/src/state/preferences';
import { useQuran } from '@/src/state/quran';
import { useSessions } from '@/src/state/session';
import { fx } from '@/src/ui/alive/fx';
import { Reveal } from '@/src/ui/alive/motion';
import { ArabicText, IconButton, IconName, Row, Screen, T } from '@/src/ui/components/primitives';
import { DiamondNumber, SurahCard, useSurahSearch } from '@/src/ui/components/surah';
import { fmtPct, fmtTime } from '@/src/ui/format';

const PASSAGES: { label: string; surah: number; from: number; to: number }[] = [
  { label: 'Al-Fâtiha', surah: 1, from: 1, to: 7 },
  { label: 'Âyat al-Kursî', surah: 2, from: 255, to: 255 },
  { label: 'Fin d’Al-Baqara', surah: 2, from: 285, to: 286 },
  { label: 'Début d’Al-Kahf', surah: 18, from: 1, to: 10 },
  { label: 'Al-Mulk', surah: 67, from: 1, to: 30 },
  { label: 'Al-Ikhlâs', surah: 112, from: 1, to: 4 },
];

const recite = (surah: number, from: number, to?: number) =>
  router.push({
    pathname: '/recite/[surah]/[ayah]',
    params: { surah: String(surah), ayah: String(from), ...(to && to > from ? { to: String(to) } : {}) },
  });

const rateOf = (s: RecitationSession) => {
  const a = s.alignment;
  return a && a.expectedCount ? a.counts.match / a.expectedCount : null;
};

const ease = Easing.out(Easing.exp);
const enter = (delay: number) => FadeInDown.delay(delay).duration(800).easing(ease).reduceMotion(ReduceMotion.System);

export default function Home() {
  const { c, scheme } = useTheme();
  const { isWide } = useLayout();
  const { setThemeMode } = usePreferences();
  const insets = useSafeAreaInsets();
  const { index } = useQuran();
  const { lastVerse, sessions } = useSessions();

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <Screen maxWidth={1160} contentStyle={{ gap: isWide ? 64 : Space.xxl, paddingHorizontal: isWide ? Space.xxl : Space.lg, paddingTop: Space.sm }}>
        <View style={{ gap: isWide ? Space.lg : Space.md }}>
          <Row style={{ justifyContent: 'flex-end' }} gap={0}>
            <IconButton
              icon={scheme === 'dark' ? 'sunny-outline' : 'moon-outline'}
              accessibilityLabel={scheme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              onPress={() => setThemeMode(scheme === 'dark' ? 'light' : 'dark')}
            />
            <IconButton icon="options-outline" accessibilityLabel="Options" onPress={() => router.push('/options')} />
          </Row>
          <Masthead />
          <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', gap: Space.lg }}>
            {index && <ContinueCard index={index} last={lastVerse} />}
            <Search index={index} />
          </View>
        </View>

        <View style={{ flexDirection: isWide ? 'row' : 'column', gap: isWide ? 72 : Space.xxl, alignItems: 'flex-start' }}>
          <View style={{ flex: isWide ? 1.45 : undefined, width: isWide ? undefined : '100%' }}>{index && <Passages index={index} />}</View>
          <View style={{ flex: isWide ? 1 : undefined, width: isWide ? undefined : '100%', gap: Space.xxl }}>
            <Progress sessions={sessions} />
            <Recent sessions={sessions} index={index} />
            <Explore />
          </View>
        </View>

        <Pressable onPress={() => router.push('/about')} accessibilityRole="link" style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'center' }}>
          <T variant="small" style={{ textDecorationLine: 'underline', textDecorationColor: c.borderStrong }}>
            À propos, sources et confidentialité
          </T>
        </Pressable>
      </Screen>
    </View>
  );
}

function Masthead() {
  const { c, fonts } = useTheme();
  const { isWide } = useLayout();
  const big = isWide ? 112 : 78;
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <Animated.View entering={FadeIn.duration(1400).easing(ease).reduceMotion(ReduceMotion.System)}>
        <Text
          accessibilityRole="header"
          accessibilityLabel="Tilâwa"
          {...fx('foiltext')}
          style={{ fontFamily: fonts.quran, fontSize: big, lineHeight: big * 1.42, color: c.gold, textAlign: 'center', writingDirection: 'rtl' }}>
          تلاوة
        </Text>
      </Animated.View>
      <Animated.View entering={enter(300)}>
        <Text
          style={{ fontFamily: fonts.display, fontSize: isWide ? 21 : 17.5, lineHeight: isWide ? 30 : 26, color: c.text, textAlign: 'center', maxWidth: 520 }}>
          Récitez, puis voyez mot par mot ce qui a été reconnu.
        </Text>
      </Animated.View>
    </View>
  );
}

function ContinueCard({ index, last }: { index: QuranIndex; last: { surah: number; ayah: number } | null }) {
  const { fonts } = useTheme();
  const { isWide } = useLayout();
  const target = last ?? { surah: 1, ayah: 1 };
  const s = index.getSurah(target.surah);
  if (!s) return null;
  const verb = last ? 'Reprendre' : 'Commencer';
  return (
    <Animated.View entering={enter(450)}>
      <Pressable
        onPress={() => recite(target.surah, target.ayah)}
        accessibilityRole="button"
        accessibilityLabel={`${verb} la récitation : ${s.nameEn}, verset ${target.ayah}`}
        {...fx('foil', 'tilt')}
        style={({ pressed }) => ({
          borderRadius: 28,
          paddingHorizontal: isWide ? 36 : 20,
          paddingVertical: isWide ? 26 : 18,
          backgroundColor: '#04211A',
          borderWidth: 1,
          borderColor: 'rgba(226,189,98,0.45)',
          opacity: pressed ? 0.92 : 1,
          overflow: 'hidden',
          boxShadow: '0 30px 60px -30px rgba(0,0,0,0.65)',
        })}>
        <Row style={{ justifyContent: 'space-between' }} gap={Space.md}>
          <View style={{ gap: 2, flexShrink: 1 }}>
            <T variant="small" style={{ color: '#C9B98C', fontSize: 13.5 }}>
              {last ? 'Là où vous en étiez' : 'Pour commencer'}
            </T>
            <Text style={{ fontFamily: fonts.displayBold, fontSize: isWide ? 32 : 25, lineHeight: isWide ? 40 : 32, color: '#F6EDD3' }}>{s.nameEn}</Text>
            <T variant="small" style={{ color: '#A9C1B5', fontSize: 13.5 }}>
              Sourate {s.number}, verset {target.ayah} sur {s.ayahCount}
            </T>
          </View>
          <ArabicText size={isWide ? 50 : 34} style={{ color: '#EBC76F', lineHeight: isWide ? 92 : 64, textAlign: 'center' }}>
            {s.nameAr}
          </ArabicText>
        </Row>
        <Row gap={10} style={{ marginTop: isWide ? Space.md : Space.sm, alignSelf: 'flex-start', backgroundColor: '#E2BD62', borderRadius: 999, paddingLeft: 8, paddingRight: 20, minHeight: 48 }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#05201A', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="mic" size={17} color="#E2BD62" />
          </View>
          <Text style={{ fontFamily: fonts.semibold, fontSize: 16, color: '#05201A' }}>{verb} la récitation</Text>
        </Row>
      </Pressable>
    </Animated.View>
  );
}

function Search({ index }: { index: QuranIndex | null }) {
  const { c, fonts } = useTheme();
  const { isWide } = useLayout();
  const [q, setQ] = useState('');
  const [focus, setFocus] = useState(false);
  const results = useSurahSearch(index?.surahs ?? [], q).slice(0, 6);
  return (
    <Animated.View entering={enter(600)}>
      <Row gap={Space.sm}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: Space.sm,
            borderWidth: 1,
            borderRadius: 999,
            borderColor: focus || q ? c.gold : c.borderStrong,
            backgroundColor: c.surface,
            paddingLeft: Space.lg,
            paddingRight: Space.xs,
          }}>
          <Ionicons name="search" size={18} color={focus ? c.gold : c.textMuted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholder={isWide ? 'Chercher une sourate : numéro ou nom' : 'Chercher une sourate'}
            placeholderTextColor={c.textMuted}
            accessibilityLabel="Rechercher une sourate"
            autoCorrect={false}
            autoCapitalize="none"
            style={{ flex: 1, minWidth: 0, minHeight: 50, color: c.text, fontFamily: fonts.regular, fontSize: 16, outlineStyle: 'none' } as object}
          />
          {q ? <IconButton icon="close" accessibilityLabel="Effacer la recherche" onPress={() => setQ('')} /> : null}
        </View>
        <Pressable
          onPress={() => router.push('/surahs')}
          accessibilityRole="link"
          accessibilityLabel="Voir les 114 sourates"
          {...fx('magnetic')}
          style={({ hovered }: PressableStateCallbackType & { hovered?: boolean }) => ({
            minHeight: 52,
            paddingHorizontal: Space.lg,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: c.borderStrong,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: hovered ? c.goldSoft : 'transparent',
          })}>
          <Ionicons name="book-outline" size={18} color={c.gold} />
          <T variant="h3">{isWide ? '114 sourates' : 'Sourates'}</T>
        </Pressable>
      </Row>
      {q.trim() ? (
        <View style={{ marginTop: Space.sm, backgroundColor: c.surface, borderRadius: 18, padding: Space.xs, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
          {results.length ? (
            results.map((s, i) => (
              <Reveal key={s.number} i={i}>
                <SurahCard s={s} />
              </Reveal>
            ))
          ) : (
            <T variant="muted" style={{ textAlign: 'center', padding: Space.md }}>
              Aucune sourate ne correspond à « {q} ».
            </T>
          )}
        </View>
      ) : null}
    </Animated.View>
  );
}

function Heading({ children }: { children: string }) {
  const { c, fonts } = useTheme();
  return (
    <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: 25, lineHeight: 33, color: c.text, paddingBottom: Space.sm }}>
      {children}
    </Text>
  );
}

function Passages({ index }: { index: QuranIndex }) {
  const { c, fonts } = useTheme();
  const { isWide } = useLayout();
  return (
    <View>
      <Heading>Passages courants</Heading>
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong }}>
        {PASSAGES.map((p, i) => {
          const s = index.getSurah(p.surah);
          const ref = p.to > p.from ? `${p.surah}:${p.from}–${p.to}` : `${p.surah}:${p.from}`;
          const n = p.to - p.from + 1;
          return (
            <Reveal key={p.label} i={i}>
              <Pressable
                onPress={() => recite(p.surah, p.from, p.to)}
                accessibilityRole="button"
                accessibilityLabel={`Réciter ${p.label}, ${ref}`}
                {...fx('foil')}
                style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: Space.lg,
                  paddingVertical: Space.sm,
                  paddingHorizontal: Space.md,
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderColor: c.border,
                  borderRadius: 14,
                  backgroundColor: pressed ? c.goldSoft : hovered ? c.surface : 'transparent',
                })}>
                <View style={{ flex: 1, gap: 1 }}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 21, lineHeight: 28, color: c.text }}>{p.label}</Text>
                  <T variant="small">
                    {ref}, {n} verset{n > 1 ? 's' : ''}
                  </T>
                </View>
                <ArabicText size={isWide ? 30 : 25} style={{ color: c.gold, lineHeight: isWide ? 58 : 48 }}>
                  {s?.nameAr ?? ''}
                </ArabicText>
              </Pressable>
            </Reveal>
          );
        })}
      </View>
    </View>
  );
}

function Progress({ sessions }: { sessions: RecitationSession[] }) {
  const { c, fonts } = useTheme();
  const done = sessions.filter((s) => s.alignment);
  if (!done.length) return null;
  const verses = done.reduce((n, s) => n + (s.ayahEnd ?? s.ayah) - s.ayah + 1, 0);
  const matched = done.reduce((n, s) => n + s.alignment!.counts.match, 0);
  const expected = done.reduce((n, s) => n + s.alignment!.expectedCount, 0);
  const bars = done.slice(0, 14).reverse();
  const tone = (r: number) => (r >= 0.9 ? c.success : r >= 0.5 ? c.gold : c.danger);

  const stat = (value: string, label: string) => (
    <View style={{ flex: 1 }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 38, lineHeight: 46, color: c.text, fontVariant: ['tabular-nums'] }}>{value}</Text>
      <T variant="small">{label}</T>
    </View>
  );

  return (
    <View style={{ gap: Space.md }}>
      <Heading>Cette session</Heading>
      <Row gap={Space.md} style={{ alignItems: 'flex-start' }}>
        {stat(String(done.length), done.length > 1 ? 'récitations' : 'récitation')}
        {stat(String(verses), verses > 1 ? 'versets' : 'verset')}
        {stat(expected ? fmtPct(matched / expected, 0) : '—', 'mots reconnus')}
      </Row>
      <View
        style={{ height: 64, flexDirection: 'row', alignItems: 'flex-end', gap: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong }}
        accessibilityLabel="Part des mots reconnus pour chaque récitation, de la plus ancienne à la plus récente">
        {bars.map((s) => {
          const r = rateOf(s) ?? 0;
          return (
            <Pressable
              key={s.id}
              onPress={() => router.push({ pathname: '/results/[id]', params: { id: s.id } })}
              accessibilityRole="button"
              accessibilityLabel={`${s.surah}:${s.ayah}, ${fmtPct(r, 0)} des mots reconnus`}
              style={{ flex: 1, maxWidth: 22, height: Math.max(3, r * 60), borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: tone(r) }}
            />
          );
        })}
      </View>
    </View>
  );
}

function Recent({ sessions, index }: { sessions: RecitationSession[]; index: QuranIndex | null }) {
  const { c } = useTheme();
  if (!sessions.length) return null;
  return (
    <View>
      <Heading>Dernières récitations</Heading>
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong }}>
        {sessions.slice(0, 6).map((s, i) => (
          <Reveal key={s.id} i={i}>
            <RecentRow s={s} name={index?.getSurah(s.surah)?.nameEn} />
          </Reveal>
        ))}
      </View>
    </View>
  );
}

function Explore() {
  const { c } = useTheme();
  const link = (icon: IconName, title: string, to: '/demo' | '/lab') => (
    <Pressable
      key={to}
      onPress={() => router.push(to)}
      accessibilityRole="link"
      {...fx('foil')}
      style={({ hovered }: PressableStateCallbackType & { hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.md,
        minHeight: 56,
        paddingHorizontal: Space.sm,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        borderRadius: 12,
        backgroundColor: hovered ? c.surface : 'transparent',
      })}>
      <Ionicons name={icon} size={19} color={c.gold} />
      <T variant="body" style={{ flex: 1 }}>
        {title}
      </T>
      <Ionicons name="chevron-forward" size={16} color={c.textFaint} />
    </Pressable>
  );
  return (
    <View>
      <Heading>Comprendre</Heading>
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.borderStrong }}>
        {link('play-circle-outline', 'Comment la reconnaissance fonctionne', '/demo')}
        {link('pulse-outline', 'Laboratoire audio', '/lab')}
      </View>
    </View>
  );
}

function RecentRow({ s, name }: { s: RecitationSession; name?: string }) {
  const { c } = useTheme();
  const range = s.ayahEnd ? `${s.ayah}–${s.ayahEnd}` : String(s.ayah);
  const r = rateOf(s);
  const status =
    r != null
      ? `${s.alignment!.counts.match} mots sur ${s.alignment!.expectedCount}`
      : s.asrError
        ? 'Reconnaissance non aboutie'
        : !s.preprocess.validation.ok
          ? 'Enregistrement non valide'
          : 'En cours…';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/results/[id]', params: { id: s.id } })}
      accessibilityRole="button"
      accessibilityLabel={`Résultat : sourate ${s.surah}, versets ${range}, ${status}`}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: Space.md,
        paddingVertical: Space.sm,
        minHeight: 58,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
        backgroundColor: pressed ? c.goldSoft : hovered ? c.surface : 'transparent',
      })}>
      <DiamondNumber n={s.surah} size={34} />
      <View style={{ flex: 1 }}>
        <T variant="h3">
          {name ?? `Sourate ${s.surah}`}, {range}
        </T>
        <T variant="small">
          {fmtTime(s.createdAt)}, {status}
        </T>
      </View>
      {r != null ? <T variant="h3" style={{ color: r >= 0.9 ? c.success : r >= 0.5 ? c.gold : c.danger }}>{fmtPct(r, 0)}</T> : null}
    </Pressable>
  );
}

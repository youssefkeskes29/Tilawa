import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { AlignmentResult, Verse } from '@/src/core/contracts';
import { splitVerseWords } from '@/src/core/quran';
import { fx } from '@/src/ui/alive/fx';
import { StarBadge } from '@/src/ui/components/ornament';
import { Row, T } from '@/src/ui/components/primitives';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[+d]);

type PassageProps = {
  verses: Verse[];
  alignment?: AlignmentResult | null;
  /** Index of each verse's first word in alignment.wordStatus (defaults to consecutive verses). */
  verseStarts?: number[];
  size?: number;
  /** Word index highlighted as a pace guide while recording. */
  guide?: number;
};

function useWords(verses: Verse[]) {
  return useMemo(
    () =>
      verses.map((v) => {
        try {
          return splitVerseWords(v).display;
        } catch {
          return v.text.split(/\s+/).filter(Boolean);
        }
      }),
    [verses],
  );
}

/** One or more verses as continuous Uthmani text, words coloured from alignment.wordStatus, each verse closed by its ayah marker. */
export function PassageText({ verses, alignment, verseStarts, size = 30, guide }: PassageProps) {
  const { c, fonts, quranScale } = useTheme();
  const words = useWords(verses);
  const status = alignment?.wordStatus;
  const starts = verseStarts ?? words.reduce<number[]>((acc, _, i) => [...acc, i === 0 ? 0 : acc[i - 1] + words[i - 1].length], []);
  const fs = size * quranScale;
  return (
    <Text
      selectable
      accessibilityLanguage="ar"
      style={{ fontFamily: fonts.quran, fontSize: fs, lineHeight: fs * 2, color: c.text, writingDirection: 'rtl', textAlign: 'right' }}>
      {verses.map((v, vi) => (
        <Text key={v.ayah}>
          {words[vi].map((w, i) => {
            const st = status?.[starts[vi] + i];
            const lit = guide != null && guide === starts[vi] + i;
            const color = lit ? c.foil : st === 'matched' ? c.success : st === 'missing' || st === 'substituted' ? c.danger : c.text;
            return (
              <Text
                key={i}
                {...fx('glow')}
                style={{
                  color,
                  textDecorationLine: st === 'missing' ? 'underline' : 'none',
                  textDecorationColor: c.danger,
                  textShadowColor: lit ? c.glow : 'transparent',
                  textShadowRadius: lit ? 14 : 0,
                }}>
                {w}{' '}
              </Text>
            );
          })}
          <Text style={{ color: c.gold }}>{'\u06DD' + toArabicDigits(v.ayah)}</Text>
          {vi < verses.length - 1 ? ' ' : ''}
        </Text>
      ))}
    </Text>
  );
}

export function VerseFrame({ verse, verses, ...rest }: Omit<PassageProps, 'verses'> & { verse?: Verse; verses?: Verse[] }) {
  const { c } = useTheme();
  const list = useMemo(() => verses ?? (verse ? [verse] : []), [verse, verses]);
  const corner = (pos: object) => (
    <View pointerEvents="none" style={[{ position: 'absolute' }, pos]}>
      <StarBadge size={16} fill={c.bg} stroke={c.gold} />
    </View>
  );
  return (
    <View style={{ borderWidth: 1, borderColor: c.borderStrong, borderRadius: 22, padding: 5, backgroundColor: c.surface }}>
      <View
        style={{
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.gold,
          borderRadius: 17,
          paddingHorizontal: Space.xl,
          paddingVertical: Space.lg,
          minHeight: 200,
          justifyContent: 'center',
          backgroundColor: c.plotBg,
        }}>
        <PassageText verses={list} {...rest} />
      </View>
      {corner({ top: -3, left: -3 })}
      {corner({ top: -3, right: -3 })}
      {corner({ bottom: -3, left: -3 })}
      {corner({ bottom: -3, right: -3 })}
    </View>
  );
}

/** Per-verse word counts of a range alignment (optional basmala words left out). */
export function perVerseScores(verses: Verse[], alignment: AlignmentResult, verseStarts: number[]) {
  return verses.map((v, i) => {
    const st = alignment.wordStatus.slice(verseStarts[i], verseStarts[i + 1] ?? alignment.wordStatus.length).filter((x) => x !== 'optional');
    const matched = st.filter((x) => x === 'matched').length;
    return { ayah: v.ayah, matched, total: st.length };
  });
}

export function WordLegend() {
  const { c } = useTheme();
  const item = (color: string, label: string) => (
    <Row gap={6}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
      <T variant="small">{label}</T>
    </Row>
  );
  return (
    <Row wrap gap={Space.lg}>
      {item(c.success, 'Reconnu')}
      {item(c.danger, 'Manquant (souligné) ou différent')}
      {item(c.textFaint, 'Pas encore vérifié')}
    </Row>
  );
}

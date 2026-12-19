import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { useLayout, useTheme } from '@/hooks/use-theme';
import { useQuran } from '@/src/state/quran';
import { useSessions } from '@/src/state/session';
import type { TimeRange } from '@/src/ui/charts';
import { Button, Panel, Row, Screen, Section, Segmented, T } from '@/src/ui/components/primitives';
import { fmtDuration, fmtTime } from '@/src/ui/format';
import { AiSection, AlignmentSection } from '@/src/ui/lab/model-sections';
import { AcquisitionSection } from '@/src/ui/lab/signal-sections';
import { FftSection, StftSection, TimeDomainSection } from '@/src/ui/lab/spectral-sections';

export default function LabRoute() {
  const { c } = useTheme();
  const { isWide } = useLayout();
  const params = useLocalSearchParams<{ id?: string }>();
  const { sessions, getSession, current, extras, lastVerse, setCurrentId } = useSessions();
  const { index } = useQuran();
  const s = getSession(params.id) ?? current;
  const [selection, setSelection] = useState<TimeRange | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);

  // reset the selection when the analysed recording changes
  if (s && s.id !== shownId) {
    setShownId(s.id);
    setSelection(null);
  }

  if (!s) {
    return (
      <Screen maxWidth={640}>
        <View style={{ alignItems: 'center', gap: Space.md, paddingVertical: Space.xxl }}>
          <T variant="title" style={{ textAlign: 'center' }}>
            Aucun enregistrement à analyser
          </T>
          <T variant="muted" style={{ textAlign: 'center' }}>
            Enregistrez un verset pour voir sa forme d’onde, son spectre, son spectrogramme et ce que le modèle en a reconnu.
          </T>
          <Button
            title="Enregistrer un verset"
            icon="mic"
            onPress={() =>
              lastVerse
                ? router.push({ pathname: '/recite/[surah]/[ayah]', params: { surah: String(lastVerse.surah), ayah: String(lastVerse.ayah) } })
                : router.push('/surahs')
            }
          />
        </View>
      </Screen>
    );
  }

  const name = index?.getSurah(s.surah)?.nameEn;
  const ex = extras[s.id];

  const col1 = (
    <>
      <Section number={1} title="Acquisition" subtitle="Échantillonnage, quantification, niveau" initiallyOpen>
        <AcquisitionSection s={s} />
      </Section>
      <Section number={2} title="Domaine temporel" subtitle="Zoom, sélection d’intervalle, écoute" initiallyOpen={isWide}>
        <TimeDomainSection s={s} selection={selection} onSelection={setSelection} />
      </Section>
      <Section number={3} title="FFT" subtitle={selection ? 'Spectre de la sélection' : 'Spectre de tout l’enregistrement'}>
        <FftSection s={s} selection={selection} />
      </Section>
    </>
  );
  const col2 = (
    <>
      <Section number={4} title="STFT / spectrogramme" subtitle="Temps × fréquence">
        <StftSection s={s} />
      </Section>
      <Section number={5} title="IA" subtitle="FastConformer-CTC, décodage glouton">
        <AiSection s={s} extras={ex} />
      </Section>
      <Section number={6} title="Alignement" subtitle="Distance d’édition mot à mot">
        <AlignmentSection s={s} />
      </Section>
    </>
  );

  return (
    <Screen maxWidth={1280}>
      <Panel tone="alt" style={{ gap: Space.sm }}>
        <Row style={{ justifyContent: 'space-between' }} wrap>
          <View>
            <T variant="label">Enregistrement analysé</T>
            <T variant="h2">
              {name ?? `Sourate ${s.surah}`} · {s.surah}:{s.ayah}
            </T>
            <T variant="small">
              {fmtTime(s.createdAt)} · {fmtDuration(s.preprocess.statsBefore.durationS)} · données réelles de cet enregistrement
            </T>
          </View>
          {s.alignment || s.asr ? (
            <Button title="Résultat" icon="document-text-outline" size="sm" variant="secondary" onPress={() => router.push({ pathname: '/results/[id]', params: { id: s.id } })} />
          ) : null}
        </Row>
        {sessions.length > 1 ? (
          <Segmented
            label="Autres enregistrements de la session"
            options={sessions.slice(0, 5).map((x) => ({ value: x.id, label: `${x.surah}:${x.ayah} · ${fmtTime(x.createdAt)}` }))}
            value={s.id}
            onChange={(id) => {
              setCurrentId(id);
              router.setParams({ id });
            }}
          />
        ) : null}
      </Panel>
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: Space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: Space.md, minWidth: 0 }}>{col1}</View>
          <View style={{ flex: 1, gap: Space.md, minWidth: 0 }}>{col2}</View>
        </View>
      ) : (
        <View style={{ gap: Space.md }}>
          {col1}
          {col2}
        </View>
      )}
      <T variant="small" style={{ color: c.textFaint }}>
        Toutes les courbes sont calculées à partir des échantillons réels de l’enregistrement, puis réduites pour l’affichage.
      </T>
    </Screen>
  );
}

import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import { useLayout, useTheme } from '@/hooks/use-theme';
import type { AlignOpType } from '@/src/core/contracts';
import { useQuran } from '@/src/state/quran';
import { usePlayback } from '@/src/state/use-playback';
import { describeAsrError } from '@/src/state/use-recitation';
import { useSessions } from '@/src/state/session';
import { ScoreRing } from '@/src/ui/alive/motion';
import { ArabicText, Button, KV, Loading, Notice, Panel, Row, Screen, Stat, T, Table } from '@/src/ui/components/primitives';
import { perVerseScores, VerseFrame, WordLegend } from '@/src/ui/components/verse';
import { fmt, fmtMs, fmtPct } from '@/src/ui/format';

const OP_LABEL: Record<AlignOpType, string> = {
  match: 'correct',
  substitute: 'substitué',
  delete: 'manquant',
  insert: 'en trop',
};

export default function ResultsRoute() {
  const { c } = useTheme();
  const { isWide } = useLayout();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { getSession, extras } = useSessions();
  const { index } = useQuran();
  const player = usePlayback();
  const s = getSession(id);

  if (!s) {
    return (
      <Screen>
        <Notice tone="warning" title="Enregistrement introuvable">
          Cet enregistrement n’est plus en mémoire (les enregistrements ne sont gardés que pendant la session, ou ils ont été supprimés).
        </Notice>
        <Button title="Choisir une sourate" onPress={() => router.replace('/surahs')} />
      </Screen>
    );
  }
  if (!index) return <Loading label="Chargement du texte…" />;
  const end = s.ayahEnd ?? s.ayah;
  const verses = index.getAyahs(s.surah).filter((v) => v.ayah >= s.ayah && v.ayah <= end);
  const ref = end > s.ayah ? `${s.surah}:${s.ayah}–${end}` : `${s.surah}:${s.ayah}`;
  const surah = index.getSurah(s.surah);
  const a = s.alignment;
  const ex = extras[s.id];
  const vm = s.asr?.verseMatch ?? null;
  const vmSurah = vm ? index.getSurah(vm.surah) : undefined;
  const sameVerse = vm ? vm.surah === s.surah && vm.ayah <= end && (vm.ayahEnd ?? vm.ayah) >= s.ayah : false;

  const left = (
    <View style={{ gap: Space.lg }}>
      <View style={{ gap: Space.md }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flexShrink: 1 }}>
            <T variant="title" style={{ fontSize: isWide ? 34 : 28, lineHeight: isWide ? 42 : 36 }}>
              {surah?.nameEn}
            </T>
            <T variant="small">Texte attendu, {ref}</T>
          </View>
          <ArabicText size={isWide ? 38 : 30} style={{ color: c.gold, lineHeight: isWide ? 72 : 58 }}>
            {surah?.nameAr}
          </ArabicText>
        </Row>
        {verses.length ? <VerseFrame verses={verses} alignment={a} verseStarts={s.verseStarts} size={isWide ? 34 : 26} /> : null}
        {a ? <WordLegend /> : null}
      </View>
      <Panel tone="open">
        <T variant="h2">Texte reconnu par le modèle</T>
        {s.asr ? (
          <ArabicText size={24}>{s.asr.text || '— (vide)'}</ArabicText>
        ) : (
          <Notice tone="danger" title={s.asrError ? describeAsrError(s.asrError).message : 'Pas de reconnaissance'}>
            {s.asrError ? <T variant="small">Raison : {s.asrError}</T> : !s.preprocess.validation.ok ? s.preprocess.validation.issues.map((i) => i.message).join(' ') : undefined}
          </Notice>
        )}
      </Panel>
      {a && s.verseStarts && (
        <Panel tone="open">
          <T variant="h2">Par verset</T>
          <Table
            columns={['Verset', 'Mots reconnus', 'Taux']}
            rows={perVerseScores(verses, a, s.verseStarts).map((v) => [`${s.surah}:${v.ayah}`, `${v.matched} / ${v.total}`, v.total ? fmtPct(v.matched / v.total, 0) : '—'])}
            rowTone={(i) => {
              const v = perVerseScores(verses, a, s.verseStarts!)[i];
              return v.matched === v.total ? 'success' : v.matched === 0 ? 'danger' : 'warning';
            }}
          />
        </Panel>
      )}
      {a && (
        <Panel tone="open">
          <T variant="h2">Alignement mot à mot</T>
          <Table
            columns={['Attendu', 'Reconnu', 'Type']}
            rtlColumns={[0, 1]}
            rows={a.ops.map((o) => [o.expected ?? '—', o.recognized ?? '—', OP_LABEL[o.type]])}
            rowTone={(i) => (a.ops[i].type === 'match' ? 'success' : a.ops[i].type === 'insert' ? 'warning' : 'danger')}
          />
        </Panel>
      )}
    </View>
  );

  const right = (
    <View style={{ gap: Space.lg }}>
      {a ? (
        <View style={{ alignItems: 'center', paddingVertical: Space.md }}>
          <ScoreRing value={a.expectedCount ? a.counts.match / a.expectedCount : 0} size={200} label="mots reconnus" />
        </View>
      ) : null}
      {a && (
        <Panel tone="open">
          <T variant="h2">Comptes</T>
          <Row wrap gap={Space.md}>
            <Stat label="corrects" value={String(a.counts.match)} tone="success" />
            <Stat label="manquants" value={String(a.counts.delete)} tone={a.counts.delete ? 'danger' : undefined} />
            <Stat label="en trop" value={String(a.counts.insert)} tone={a.counts.insert ? 'warning' : undefined} />
            <Stat label="substitués" value={String(a.counts.substitute)} tone={a.counts.substitute ? 'danger' : undefined} />
          </Row>
          <KV
            rows={[
              ['Mots attendus (N)', String(a.expectedCount)],
              ['Mots reconnus', String(a.recognizedCount)],
              ['WER = (S + D + I) / N', `${fmtPct(a.wer)}`],
              ['CER (caractères, sans espaces)', fmtPct(a.cer)],
            ]}
          />
        </Panel>
      )}
      <Panel tone="open">
        <T variant="h2">Temps mesurés</T>
        <KV
          rows={[
            ['Prétraitement', fmtMs(s.timings.preprocessMs)],
            ['Chargement du modèle', ex?.modelLoadMs != null ? fmtMs(ex.modelLoadMs) : 'déjà en mémoire'],
            ['Inférence', fmtMs(s.asr?.inferenceMs)],
            ...(s.asrPieces && s.asrPieces > 1 ? ([['Morceaux envoyés au modèle', String(s.asrPieces)]] as [string, string][]) : []),
            ['Reconnaissance (total ASR)', fmtMs(s.timings.asrMs)],
            ['Alignement', fmtMs(s.timings.alignMs)],
            ['Total', fmtMs(s.timings.totalMs)],
          ]}
        />
      </Panel>
      {s.asr && (
        <Panel tone="open">
          <T variant="h2">Verset identifié par le comparateur</T>
          {vm ? (
            <>
              <KV
                rows={[
                  ['Verset', `${vm.surah}:${vm.ayah}${vm.ayahEnd && vm.ayahEnd !== vm.ayah ? `–${vm.ayahEnd}` : ''}${vmSurah ? ` (${vmSurah.nameEn})` : ''}`],
                  ['Score de correspondance du texte (pas une confiance du modèle)', fmt(vm.score, 3)],
                  ['Accepté par le filtre de confiance du comparateur', vm.trusted ? 'oui' : 'non'],
                  ['Correspond au verset choisi', sameVerse ? 'oui' : 'non'],
                ]}
              />
            </>
          ) : (
            <T variant="muted">Aucun verset identifié à partir du texte reconnu.</T>
          )}
        </Panel>
      )}
      <Row wrap>
        <Button
          title="Réessayer"
          icon="refresh"
          onPress={() => router.push({ pathname: '/recite/[surah]/[ayah]', params: { surah: String(s.surah), ayah: String(s.ayah) } })}
        />
        <Button
          title={player.playing ? 'Arrêter' : 'Écouter'}
          icon={player.playing ? 'stop' : 'play'}
          variant="secondary"
          onPress={() => (player.playing ? player.stop() : player.play(s.preprocess.monoOriginal, s.preprocess.originalSampleRate))}
        />
        <Button title="Analyser dans le labo" icon="pulse-outline" variant="secondary" onPress={() => router.push({ pathname: '/lab', params: { id: s.id } })} />
      </Row>
    </View>
  );

  return (
    <Screen maxWidth={1200}>
      {isWide ? (
        <View style={{ flexDirection: 'row', gap: Space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: 1.3 }}>{left}</View>
          <View style={{ flex: 1 }}>{right}</View>
        </View>
      ) : (
        <>
          {left}
          {right}
        </>
      )}
    </Screen>
  );
}

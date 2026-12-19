import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useLayout, useTheme } from '@/hooks/use-theme';
import type { QuranIndex, RecitationSession, Verse } from '@/src/core/contracts';
import { useQuran } from '@/src/state/quran';
import { RecitationStage, useRecitation } from '@/src/state/use-recitation';
import { usePlayback } from '@/src/state/use-playback';
import { useSessions } from '@/src/state/session';
import { LevelMeter, WaveformChart } from '@/src/ui/charts';
import { LiveRibbon, MicRing, Reveal, ScoreRing } from '@/src/ui/alive/motion';
import { ArabicText, Button, Loading, Notice, Row, Screen, Stat, T } from '@/src/ui/components/primitives';
import { perVerseScores, VerseFrame, WordLegend } from '@/src/ui/components/verse';
import { fmtClock, fmtPct } from '@/src/ui/format';

function neighbour(index: QuranIndex, surah: number, ayah: number, dir: 1 | -1): { surah: number; ayah: number } | null {
  const s = index.getSurah(surah);
  if (!s) return null;
  if (dir === 1) {
    if (ayah < s.ayahCount) return { surah, ayah: ayah + 1 };
    return surah < 114 ? { surah: surah + 1, ayah: 1 } : null;
  }
  if (ayah > 1) return { surah, ayah: ayah - 1 };
  const p = index.getSurah(surah - 1);
  return p ? { surah: p.number, ayah: p.ayahCount } : null;
}

export default function ReciteRoute() {
  const params = useLocalSearchParams<{ surah: string; ayah: string; to?: string }>();
  const surahN = Number(params.surah);
  const ayahN = Number(params.ayah);
  const { index, error } = useQuran();
  const { setLastVerse } = useSessions();
  const verse = index?.getVerse(surahN, ayahN);

  useEffect(() => {
    if (verse) setLastVerse(verse.surah, verse.ayah);
  }, [verse, setLastVerse]);

  if (error) return <Notice tone="danger" title="Texte indisponible">{error}</Notice>;
  if (!index) return <Loading label="Chargement du texte…" />;
  if (!verse) {
    return (
      <View style={{ flex: 1, padding: Space.lg, backgroundColor: 'transparent' }}>
        <Notice tone="warning" title="Verset introuvable">{`Sourate ${params.surah}, verset ${params.ayah} n’existe pas.`}</Notice>
      </View>
    );
  }
  const count = index.getSurah(verse.surah)!.ayahCount;
  const to = Math.min(count, Math.max(verse.ayah, Number(params.to) || verse.ayah));
  return <Workspace key={`${verse.surah}:${verse.ayah}-${to}`} verse={verse} to={to} index={index} />;
}

function Workspace({ verse, to, index }: { verse: Verse; to: number; index: QuranIndex }) {
  const { c, fonts } = useTheme();
  const { isWide } = useLayout();
  const surah = index.getSurah(verse.surah)!;
  const { getSession } = useSessions();
  const verses = useMemo(() => index.getAyahs(verse.surah).filter((v) => v.ayah >= verse.ayah && v.ayah <= to), [index, verse, to]);
  const isRange = verses.length > 1;
  const { stage, live, start, stop, cancel, reset } = useRecitation(verses);
  const sessionId = 'sessionId' in stage ? stage.sessionId : undefined;
  const session = getSession(sessionId);
  const prev = neighbour(index, verse.surah, verse.ayah, -1);
  const next = neighbour(index, verse.surah, to, 1);
  const wordCount = useMemo(() => verses.reduce((n, v) => n + v.text.split(/\s+/).filter(Boolean).length, 0), [verses]);
  const guide = stage.kind === 'recording' ? Math.min(wordCount - 1, Math.floor(live.elapsedMs / 900)) : undefined;
  const busy = stage.kind === 'recording' || stage.kind === 'starting' || stage.kind === 'preprocessing' || stage.kind === 'loadingModel' || stage.kind === 'recognizing';

  const go = (t: { surah: number; ayah: number }, end?: number) =>
    router.replace({
      pathname: '/recite/[surah]/[ayah]',
      params: { surah: String(t.surah), ayah: String(t.ayah), ...(end && end > t.ayah ? { to: String(end) } : {}) },
    });
  const setRange = (from: number, end: number) => go({ surah: verse.surah, ayah: from }, end);

  const verseBlock = (
    <View style={{ gap: Space.md }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flexShrink: 1 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: isWide ? 36 : 28, lineHeight: isWide ? 44 : 36, color: c.text }}>{surah.nameEn}</Text>
          <T variant="small">
            Sourate {surah.number}, {isRange ? `versets ${verse.ayah} à ${to}` : `verset ${verse.ayah}`}
          </T>
        </View>
        <ArabicText size={isWide ? 40 : 30} style={{ color: c.gold, lineHeight: isWide ? 76 : 58 }}>
          {surah.nameAr}
        </ArabicText>
      </Row>
      <RangePicker from={verse.ayah} to={to} count={surah.ayahCount} disabled={busy} onChange={setRange} />
      <VerseFrame
        verses={verses}
        alignment={stage.kind === 'done' ? session?.alignment : null}
        verseStarts={session?.verseStarts}
        size={wordCount <= 24 ? (isWide ? 46 : 32) : isWide ? 36 : 28}
        guide={guide}
      />
      {stage.kind === 'recording' ? <T variant="small">Le mot doré avance à un rythme indicatif, pas selon votre voix.</T> : null}
      {stage.kind === 'done' && session?.alignment ? <WordLegend /> : null}
    </View>
  );

  const nav = (
    <Row style={{ justifyContent: 'space-between' }}>
      <Button title="Verset précédent" icon="chevron-back" variant="ghost" size="sm" disabled={!prev || busy} onPress={() => prev && go(prev)} />
      <Button title={isRange ? 'Verset après le passage' : 'Verset suivant'} icon="chevron-forward" variant="ghost" size="sm" disabled={!next || busy} onPress={() => next && go(next)} />
    </Row>
  );

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <Stack.Screen options={{ title: `${surah.nameEn} ${verse.ayah}${isRange ? `–${to}` : ''}` }} />
      <Screen maxWidth={1200}>
        <View style={{ flexDirection: isWide ? 'row' : 'column', gap: Space.lg, alignItems: 'flex-start' }}>
          <View style={{ flex: isWide ? 1.2 : undefined, width: isWide ? undefined : '100%', gap: Space.md }}>
            {verseBlock}
            {nav}
          </View>
          <View style={{ flex: isWide ? 1 : undefined, width: isWide ? undefined : '100%', gap: Space.md }}>
            <RecorderPanel wide={isWide} stage={stage} live={live} session={session} verses={verses} onStart={start} onStop={stop} onCancel={cancel} onRetry={reset} />
          </View>
        </View>
      </Screen>
    </View>
  );
}

function Step({ label, state }: { label: string; state: 'todo' | 'active' | 'done' }) {
  const { c } = useTheme();
  return (
    <Row gap={Space.sm} style={{ minHeight: 28 }}>
      {state === 'active' ? (
        <ActivityIndicator size="small" color={c.primary} />
      ) : (
        <Ionicons name={state === 'done' ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={state === 'done' ? c.success : c.textFaint} />
      )}
      <T variant={state === 'todo' ? 'muted' : 'body'}>{label}</T>
    </Row>
  );
}

function RecorderPanel({
  wide,
  stage,
  live,
  session,
  verses,
  onStart,
  onStop,
  onCancel,
  onRetry,
}: {
  wide: boolean;
  stage: RecitationStage;
  live: ReturnType<typeof useRecitation>['live'];
  session: RecitationSession | null;
  verses: Verse[];
  onStart: () => void;
  onStop: () => void;
  onCancel: () => void;
  onRetry: () => void;
}) {
  const { c, fonts } = useTheme();
  const player = usePlayback();
  const k = stage.kind;
  const processing = k === 'preprocessing' || k === 'loadingModel' || k === 'recognizing';
  const pre = session?.preprocess;

  const playButton = pre ? (
    <Button
      title={player.playing ? 'Arrêter' : 'Écouter'}
      icon={player.playing ? 'stop' : 'play'}
      variant="secondary"
      size="sm"
      onPress={() => (player.playing ? player.stop() : player.play(pre.monoOriginal, pre.originalSampleRate))}
      accessibilityLabel={player.playing ? 'Arrêter la lecture' : 'Écouter l’enregistrement'}
    />
  ) : null;

  return (
    <View style={{ gap: Space.lg, paddingTop: wide ? Space.xxl : 0 }}>
      {(k === 'idle' || k === 'starting') && (
        <View style={{ alignItems: 'center', gap: Space.xs }}>
          <MicRing recording={false} onPress={onStart} disabled={k === 'starting'} />
          <T variant="muted" style={{ textAlign: 'center', maxWidth: 360 }}>
            {k === 'starting'
              ? 'Ouverture du micro…'
              : verses.length > 1
                ? `Appuyez, récitez les ${verses.length} versets d’un trait, puis appuyez à nouveau. Vous pouvez vous arrêter avant la fin.`
                : 'Appuyez, récitez le verset, puis appuyez à nouveau.'}
          </T>
        </View>
      )}

      {k === 'recording' && (
        <View style={{ gap: Space.md, alignItems: 'center' }}>
          <Row gap={8}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.danger }} />
            <Text
              style={{ fontFamily: fonts.display, fontSize: 34, lineHeight: 40, color: c.text, fontVariant: ['tabular-nums'] }}
              accessibilityLabel={`Enregistrement, ${Math.round(live.elapsedMs / 1000)} secondes`}>
              {fmtClock(live.elapsedMs)}
            </Text>
          </Row>
          <LiveRibbon envelope={live.envelope} />
          <MicRing recording dbfs={live.levelDbfs} onPress={onStop} />
          <View style={{ width: '100%' }}>
            <T variant="small">Niveau (dBFS)</T>
            <LevelMeter dbfs={live.levelDbfs} />
          </View>
          <Button title="Annuler" variant="ghost" size="sm" onPress={onCancel} accessibilityLabel="Annuler l’enregistrement" />
        </View>
      )}

      {pre && k !== 'recording' && k !== 'idle' && (
        <View style={{ gap: Space.xs }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T variant="label">Votre enregistrement</T>
            {playButton}
          </Row>
          <WaveformChart
            samples={pre.monoOriginal}
            sampleRate={pre.originalSampleRate}
            silenceRegions={pre.statsBefore.silenceRegions}
            playhead={player.playhead}
            height={130}
          />
          {player.error ? <T variant="small" style={{ color: c.danger }}>Lecture impossible : {player.error}</T> : null}
        </View>
      )}

      {processing && (
        <View style={{ gap: 2 }}>
          <Step label="Prétraitement (mono, 16 kHz)" state={k === 'preprocessing' ? 'active' : 'done'} />
          <Step label="Chargement du modèle" state={k === 'loadingModel' ? 'active' : k === 'recognizing' ? 'done' : 'todo'} />
          <Step
            label={pre && pre.asrInput.length > 25 * 16000 ? 'Reconnaissance, morceau par morceau…' : 'Reconnaissance…'}
            state={k === 'recognizing' ? 'active' : 'todo'}
          />
        </View>
      )}

      {k === 'invalid' && (
        <View style={{ gap: Space.sm }}>
          {stage.issues.map((i, n) => (
            <Notice key={n} tone={i.severity === 'error' ? 'danger' : 'warning'} title={i.severity === 'error' ? 'Enregistrement non utilisable' : 'Attention'}>
              {i.message}
            </Notice>
          ))}
          <T variant="small">La reconnaissance n’a pas été lancée.</T>
        </View>
      )}

      {k === 'error' && (
        <Notice tone="danger" title={stage.message}>
          {stage.detail ? <T variant="small">Raison : {stage.detail}</T> : undefined}
        </Notice>
      )}

      {k === 'done' && session?.alignment && (
        <Reveal style={{ gap: Space.md }}>
          <View style={{ alignItems: 'center' }}>
            <ScoreRing value={session.alignment.expectedCount ? session.alignment.counts.match / session.alignment.expectedCount : 0} label="mots reconnus" />
          </View>
          {session.verseStarts ? <VerseScores verses={verses} session={session} /> : null}
          <T variant="label">Texte reconnu</T>
          <ArabicText size={22}>{session.asr?.text || '—'}</ArabicText>
          <Row wrap gap={Space.md}>
            <Stat label="corrects" value={String(session.alignment.counts.match)} tone="success" />
            <Stat label="manquants" value={String(session.alignment.counts.delete)} tone={session.alignment.counts.delete ? 'danger' : undefined} />
            <Stat label="substitués" value={String(session.alignment.counts.substitute)} tone={session.alignment.counts.substitute ? 'danger' : undefined} />
            <Stat label="en trop" value={String(session.alignment.counts.insert)} tone={session.alignment.counts.insert ? 'warning' : undefined} />
            <Stat label="WER" value={fmtPct(session.alignment.wer, 0)} />
          </Row>
        </Reveal>
      )}

      {(k === 'done' || k === 'invalid' || k === 'error') && (
        <View style={{ gap: Space.sm }}>
          <Row wrap>
            <Button title="Réessayer" icon="refresh" variant={k === 'done' ? 'secondary' : 'primary'} onPress={onRetry} accessibilityLabel="Réessayer l’enregistrement" />
            {session && (k === 'done' || session.asr) ? (
              <Button
                title="Voir le résultat"
                icon="document-text-outline"
                variant={k === 'done' ? 'primary' : 'secondary'}
                onPress={() => router.push({ pathname: '/results/[id]', params: { id: session.id } })}
              />
            ) : null}
            {session ? (
              <Button title="Analyser dans le labo" icon="pulse-outline" variant="secondary" onPress={() => router.push({ pathname: '/lab', params: { id: session.id } })} />
            ) : null}
          </Row>
        </View>
      )}
    </View>
  );
}

function Stepper({ label, value, min, max, onChange, disabled }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; disabled?: boolean }) {
  const { c, fonts } = useTheme();
  const btn = (icon: 'remove' | 'add', v: number, off: boolean) => (
    <Pressable
      onPress={() => onChange(v)}
      disabled={off || disabled}
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${icon === 'add' ? 'plus' : 'moins'}`}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: Radius.sm,
        backgroundColor: pressed ? c.surfaceAlt : 'transparent',
        opacity: off || disabled ? 0.35 : 1,
      })}>
      <Ionicons name={icon} size={18} color={c.primary} />
    </Pressable>
  );
  return (
    <Row gap={2}>
      <T variant="small" style={{ marginRight: 4 }}>
        {label}
      </T>
      {btn('remove', value - 1, value <= min)}
      <T style={{ fontFamily: fonts.semibold, minWidth: 30, textAlign: 'center' }} accessibilityLabel={`${label} ${value}`}>
        {value}
      </T>
      {btn('add', value + 1, value >= max)}
    </Row>
  );
}

function RangePicker({ from, to, count, onChange, disabled }: { from: number; to: number; count: number; onChange: (from: number, to: number) => void; disabled?: boolean }) {
  const { c } = useTheme();
  const chip = (label: string, f: number, t: number) => {
    const sel = f === from && t === to;
    return (
      <Pressable
        key={label}
        onPress={() => onChange(f, t)}
        disabled={disabled || sel}
        accessibilityRole="button"
        accessibilityState={{ selected: sel }}
        style={({ pressed }) => ({
          paddingHorizontal: 12,
          minHeight: 32,
          justifyContent: 'center',
          borderRadius: 16,
          borderWidth: 1,
          borderColor: sel ? c.primary : c.border,
          backgroundColor: sel ? c.primarySoft : pressed ? c.surfaceAlt : 'transparent',
        })}>
        <T variant="small" style={{ color: sel ? c.primary : c.text }}>
          {label}
        </T>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: Space.sm, paddingVertical: Space.xs }}>
      <Row wrap gap={Space.lg}>
        <Stepper label="Du verset" value={from} min={1} max={count} disabled={disabled} onChange={(f) => onChange(f, Math.max(f, to))} />
        <Stepper label="au verset" value={to} min={from} max={count} disabled={disabled} onChange={(t) => onChange(from, t)} />
      </Row>
      {count > 1 && (
        <Row wrap gap={Space.sm}>
          {chip('Ce verset seul', from, from)}
          {from + 4 < count ? chip('5 versets', from, from + 4) : null}
          {chip('Jusqu’à la fin', from, count)}
          {chip('Toute la sourate', 1, count)}
        </Row>
      )}
    </View>
  );
}

function VerseScores({ verses, session }: { verses: Verse[]; session: RecitationSession }) {
  const { c, fonts } = useTheme();
  if (!session.alignment || !session.verseStarts) return null;
  const scores = perVerseScores(verses, session.alignment, session.verseStarts);
  return (
    <View style={{ gap: Space.xs }}>
      <T variant="label">Par verset</T>
      <Row wrap gap={6}>
        {scores.map((v) => {
          const full = v.total > 0 && v.matched === v.total;
          const none = v.matched === 0;
          const color = full ? c.success : none ? c.danger : c.warning;
          return (
            <View
              key={v.ayah}
              accessibilityLabel={`Verset ${v.ayah} : ${v.matched} mots reconnus sur ${v.total}`}
              style={{ minWidth: 54, paddingHorizontal: 8, paddingVertical: 4, borderRadius: Radius.sm, borderWidth: 1, borderColor: color, alignItems: 'center' }}>
              <T style={{ fontFamily: fonts.semibold, fontSize: 13, color }}>{v.ayah}</T>
              <T variant="small">
                {v.matched}/{v.total}
              </T>
            </View>
          );
        })}
      </Row>
    </View>
  );
}

import React from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import type { RecitationSession } from '@/src/core/contracts';
import { WaveformChart } from '@/src/ui/charts';
import { Formula, KV, Notice, T, Table, Theory } from '@/src/ui/components/primitives';
import { fmt, fmtDb, fmtDuration, fmtHz, fmtInt, fmtPct } from '@/src/ui/format';

/** 1 — Acquisition: what the microphone delivered. */
export function AcquisitionSection({ s }: { s: RecitationSession }) {
  const sig = s.signal;
  const st = s.preprocess.statsBefore;
  const fs = sig.sampleRate;
  return (
    <View style={{ gap: Space.md }}>
      <WaveformChart samples={s.preprocess.monoOriginal} sampleRate={s.preprocess.originalSampleRate} height={150} label="Forme d’onde brute" />
      <KV
        rows={[
          ['Durée', fmtDuration(st.durationS)],
          ['Fréquence d’échantillonnage fs', fmtHz(fs)],
          ['Canaux', String(sig.channels.length)],
          ['Codage', sig.encoding],
          ['Fréquence de Nyquist fs/2', fmtHz(fs / 2)],
        ]}
      />
      <Theory>
        <T variant="muted">
          Le micro produit une tension continue. Le convertisseur la mesure à intervalles réguliers : c’est l’échantillonnage, à fs
          échantillons par seconde. Chaque mesure est arrondie à un nombre fini de niveaux : c’est la quantification (2^b niveaux pour b
          bits). La suite de nombres obtenue est le signal PCM (modulation par impulsions codées).
        </T>
        <Formula
          expr="x[n] = x_a(n·Ts),  Ts = 1/fs ;   fs ≥ 2·f_max (Nyquist)"
          symbols={[
            ['x_a(t)', 'signal analogique (tension du micro)'],
            ['x[n]', 'n-ième échantillon numérique'],
            ['Ts', 'période d’échantillonnage'],
            ['f_max', 'plus haute fréquence présente ; au-delà de fs/2 apparaît le repliement (aliasing)'],
          ]}
        />
        <Formula
          expr="dBFS = 20·log10(|x| / 1)"
          symbols={[['1', 'pleine échelle : un échantillon à ±1 est le maximum représentable ; 0 dBFS = saturation']]}
        />
      </Theory>
    </View>
  );
}

/** 2 — Preprocessing: what was changed before the model. */
export function PreprocessSection({ s }: { s: RecitationSession }) {
  const p = s.preprocess;
  const a = p.statsAfter;
  const b = p.statsBefore;
  return (
    <View style={{ gap: Space.md }}>
      <Table
        columns={['Étape', 'Appliquée', 'fs', 'Canaux', 'Échantillons', 'Durée']}
        rows={p.steps.map((st) => [
          st.title,
          st.applied ? 'oui' : 'non',
          `${fmtInt(st.before.sampleRate)} → ${fmtInt(st.after.sampleRate)}`,
          `${st.before.channels} → ${st.after.channels}`,
          `${fmtInt(st.before.numSamples)} → ${fmtInt(st.after.numSamples)}`,
          `${fmt(st.before.durationS, 3)} → ${fmt(st.after.durationS, 3)} s`,
        ])}
      />
      {p.steps.map((st) => (
        <T key={st.id} variant="small">
          <T variant="small" style={{ fontWeight: '600' }}>
            {st.title} :{' '}
          </T>
          {st.reason}
        </T>
      ))}
      <T variant="label">Signal envoyé au modèle (mono, 16 kHz) · zones grisées = silence</T>
      <WaveformChart samples={p.asrInput} sampleRate={p.asrSampleRate} silenceRegions={a.silenceRegions} height={140} label="Signal prétraité avec zones de silence" />
      <KV
        rows={[
          ['Crête avant → après', `${fmtDb(b.peakDbfs)}FS → ${fmtDb(a.peakDbfs)}FS`],
          ['RMS avant → après', `${fmtDb(b.rmsDbfs)}FS → ${fmtDb(a.rmsDbfs)}FS`],
          ['Échantillons saturés (|x| ≥ 0,999)', `${fmtInt(b.clippedSamples)} (${fmtPct(b.clippingRatio, 2)})`],
          ['Part de silence', `${fmtPct(a.silenceRatio, 0)} (seuil ${fmtDb(a.silenceThresholdDbfs, 0)}FS)`],
          ['Plancher de bruit (estimé)', `${fmtDb(a.noiseFloorDbfsEstimate)}FS`],
          ['RSB / SNR (estimé)', a.snrDbEstimate != null ? fmtDb(a.snrDbEstimate) : 'pas d’estimation valable'],
        ]}
      />
      {p.validation.issues.map((i, k) => (
        <Notice key={k} tone={i.severity === 'error' ? 'danger' : 'warning'}>
          {i.message}
        </Notice>
      ))}
      <Theory>
        <T variant="muted">
          Le modèle attend un seul canal à 16 000 échantillons par seconde. Le passage en mono fait la moyenne des canaux. Le
          rééchantillonnage change fs : on filtre d’abord sous la nouvelle fréquence de Nyquist (8 kHz) pour éviter le repliement,
          puis on interpole. Le signal n’est pas normalisé en crête : le modèle normalise lui-même ses caractéristiques.
        </T>
        <Formula
          expr="x_mono[n] = (1/C)·Σ_c x_c[n]"
          symbols={[
            ['C', 'nombre de canaux'],
            ['x_c[n]', 'échantillon n du canal c'],
          ]}
        />
        <T variant="muted">
          Le plancher de bruit est le RMS des 10 % de trames de 30 ms les plus calmes ; le RSB compare les trames de parole à ce
          plancher. Ce sont des estimations : on ne connaît pas le bruit seul.
        </T>
      </Theory>
    </View>
  );
}

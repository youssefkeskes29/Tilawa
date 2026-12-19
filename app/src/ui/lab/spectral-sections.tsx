import React, { useState } from 'react';
import { View } from 'react-native';

import { Space } from '@/constants/theme';
import type { RecitationSession, WindowType } from '@/src/core/contracts';
import { computeMel, computeSpectrum, computeStft, nextPow2 } from '@/src/core/dsp';
import { usePlayback } from '@/src/state/use-playback';
import { LogMelChart, MelFilterBankChart, RangeSlider, SpectrogramChart, SpectrumChart, TimeRange, WaveformChart } from '@/src/ui/charts';
import { Button, Formula, KV, Loading, Notice, Row, Segmented, T, Table, Theory } from '@/src/ui/components/primitives';
import { useDeferred } from '@/src/ui/lab/use-deferred';
import { fmt, fmtHz, fmtInt } from '@/src/ui/format';

const WINDOWS: { value: WindowType; label: string }[] = [
  { value: 'hann', label: 'Hann' },
  { value: 'hamming', label: 'Hamming' },
  { value: 'rectangular', label: 'Rectangulaire' },
];

const MAX_FFT = 1 << 18;


export function TimeDomainSection({
  s,
  selection,
  onSelection,
}: {
  s: RecitationSession;
  selection: TimeRange | null;
  onSelection: (r: TimeRange | null) => void;
}) {
  const x = s.preprocess.asrInput;
  const fs = s.preprocess.asrSampleRate;
  const dur = x.length / fs;
  const [view, setView] = useState<TimeRange>({ start: 0, end: dur });
  const player = usePlayback();

  const zoom = (factor: number) => {
    const centre = selection ? (selection.start + selection.end) / 2 : (view.start + view.end) / 2;
    const half = Math.max(0.005, Math.min(dur, (view.end - view.start) * factor) / 2);
    let a = centre - half;
    let b = centre + half;
    if (a < 0) [a, b] = [0, Math.min(dur, b - a)];
    if (b > dur) [a, b] = [Math.max(0, a - (b - dur)), dur];
    setView({ start: a, end: b });
  };

  const sel = selection ?? { start: 0, end: dur };
  const s0 = Math.floor(sel.start * fs);
  const s1 = Math.min(x.length, Math.ceil(sel.end * fs));

  return (
    <View style={{ gap: Space.md }}>
      <WaveformChart
        samples={x}
        sampleRate={fs}
        view={view}
        selection={selection}
        onSelect={onSelection}
        playhead={player.playhead}
        height={180}
        label="Forme d’onde interactive, glissez pour sélectionner"
      />
      <Row wrap>
        <Button title="Zoom +" icon="add" size="sm" variant="secondary" onPress={() => zoom(0.5)} accessibilityLabel="Zoomer" />
        <Button title="Zoom −" icon="remove" size="sm" variant="secondary" onPress={() => zoom(2)} accessibilityLabel="Dézoomer" />
        <Button
          title="Voir la sélection"
          size="sm"
          variant="secondary"
          disabled={!selection}
          onPress={() => selection && setView({ start: selection.start, end: selection.end })}
        />
        <Button title="Tout afficher" size="sm" variant="ghost" onPress={() => setView({ start: 0, end: dur })} />
      </Row>
      <View>
        <T variant="label">Intervalle sélectionné</T>
        <RangeSlider
          min={0}
          max={dur}
          value={[sel.start, sel.end]}
          onChange={([a, b]) => onSelection({ start: a, end: b })}
          accessibilityLabel="Intervalle sélectionné"
        />
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="monoSmall">
            {fmt(sel.start, 3)} s → {fmt(sel.end, 3)} s · {fmtInt(s1 - s0)} échantillons
          </T>
          {selection ? <Button title="Effacer" size="sm" variant="ghost" onPress={() => onSelection(null)} accessibilityLabel="Effacer la sélection" /> : null}
        </Row>
      </View>
      <Row wrap>
        <Button
          title={player.playing ? 'Arrêter' : selection ? 'Écouter la sélection' : 'Écouter tout'}
          icon={player.playing ? 'stop' : 'play'}
          size="sm"
          onPress={() => (player.playing ? player.stop() : player.play(x.subarray(s0, s1), fs, sel.start))}
        />
      </Row>
      {player.error ? <Notice tone="danger">{`Lecture impossible : ${player.error}`}</Notice> : null}
      <Theory>
        <T variant="muted">
          Le domaine temporel montre directement x[n] : l’amplitude de chaque échantillon en fonction du temps t = n / fs. À l’écran,
          chaque colonne de pixels affiche le minimum et le maximum des échantillons qu’elle couvre (enveloppe), car il y a bien plus
          d’échantillons que de pixels. Sélectionnez une syllabe ou une voyelle tenue : les modules FFT l’analyseront.
        </T>
      </Theory>
    </View>
  );
}


export function FftSection({ s, selection }: { s: RecitationSession; selection: TimeRange | null }) {
  const x = s.preprocess.asrInput;
  const fs = s.preprocess.asrSampleRate;
  const [win, setWin] = useState<WindowType>('hann');
  const start = selection ? Math.max(0, Math.floor(selection.start * fs)) : 0;
  const wanted = selection ? Math.min(x.length - start, Math.ceil((selection.end - selection.start) * fs)) : x.length;
  const length = Math.max(2, Math.min(wanted, MAX_FFT));
  const fftSize = Math.min(MAX_FFT, nextPow2(length));

  const { value: spec, pending, error } = useDeferred(
    () => computeSpectrum(x, fs, { start, length, fftSize, window: win, maxPeaks: 8 }),
    [x, fs, start, length, fftSize, win],
  );

  return (
    <View style={{ gap: Space.md }}>
      <T variant="small">
        Analyse de {selection ? `la sélection (${fmt(selection.start, 3)}–${fmt(selection.end, 3)} s)` : 'tout l’enregistrement'} : L ={' '}
        {fmtInt(length)} échantillons
        {wanted > length ? ` (limité aux ${fmtInt(MAX_FFT)} premiers sur ${fmtInt(wanted)})` : length < fftSize ? `, complétés par des zéros jusqu’à N = ${fmtInt(fftSize)}` : ` = N`}.
      </T>
      <Segmented label="Fenêtre" options={WINDOWS} value={win} onChange={setWin} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {spec ? (
        <View style={{ opacity: pending ? 0.5 : 1, gap: Space.md }}>
          <SpectrumChart spectrum={spec} />
          <KV
            rows={[
              ['Taille de FFT N', fmtInt(spec.fftSize)],
              ['Résolution Δf = fs / N', fmtHz(spec.resolutionHz)],
              ['Bande analysée', `0 – ${fmtHz(fs / 2)}`],
            ]}
          />
          <T variant="label">Pics principaux</T>
          <Table columns={['#', 'Fréquence', 'Magnitude']} rows={spec.peaks.slice(0, 5).map((p, i) => [i + 1, fmtHz(p.freqHz), `${fmt(p.magnitudeDb, 1)} dB`])} />
          <T variant="small">Un pic est une fréquence où l’énergie se concentre (souvent un harmonique de la voix) ; ce n’est pas un phonème ni une lettre.</T>
        </View>
      ) : (
        <Loading label="Calcul de la FFT…" />
      )}
      <Theory>
        <T variant="muted">
          La transformée de Fourier discrète décompose le segment en sinusoïdes. Chaque X[k] dit quelle quantité de la fréquence
          f_k = k·fs/N est présente. La FFT est l’algorithme rapide (N·log N opérations) qui la calcule. La fenêtre atténue les bords du
          segment pour limiter les fuites spectrales.
        </T>
        <Formula
          expr="X[k] = Σ_{n=0}^{N−1} x[n] · e^(−j2πkn/N)"
          symbols={[
            ['x[n]', 'échantillon n du segment (multiplié par la fenêtre)'],
            ['N', 'nombre de points de la FFT (puissance de 2)'],
            ['k', 'indice de fréquence, f_k = k·fs/N, de 0 à N/2'],
            ['n', 'indice de temps dans le segment'],
            ['j', 'unité imaginaire, j² = −1'],
            ['|X[k]|', 'amplitude, affichée en dB : 20·log10|X[k]|'],
            ['Δf = fs/N', 'écart entre deux raies : la résolution en fréquence'],
          ]}
        />
      </Theory>
    </View>
  );
}


export function StftSection({ s }: { s: RecitationSession }) {
  const x = s.preprocess.asrInput;
  const fs = s.preprocess.asrSampleRate;
  const [frameLength, setFrame] = useState(400);
  const [hopLength, setHop] = useState(160);
  const [win, setWin] = useState<WindowType>('hann');

  const { value: stft, pending, error } = useDeferred(() => computeStft(x, fs, { frameLength, hopLength, window: win }), [x, fs, frameLength, hopLength, win]);

  return (
    <View style={{ gap: Space.md }}>
      <Row wrap gap={Space.lg} style={{ alignItems: 'flex-start' }}>
        <Segmented
          label="Longueur de trame"
          options={[256, 400, 512, 1024].map((v) => ({ value: v, label: String(v) }))}
          value={frameLength}
          onChange={setFrame}
        />
        <Segmented label="Pas H" options={[80, 160, 256].map((v) => ({ value: v, label: String(v) }))} value={hopLength} onChange={setHop} />
        <Segmented label="Fenêtre" options={WINDOWS} value={win} onChange={setWin} />
      </Row>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {stft ? (
        <View style={{ opacity: pending ? 0.5 : 1, gap: Space.md }}>
          <SpectrogramChart stft={stft} />
          <KV
            rows={[
              ['Trame', `${stft.frameLength} échantillons = ${fmt((stft.frameLength / fs) * 1000, 1)} ms`],
              ['Pas H', `${stft.hopLength} échantillons = ${fmt((stft.hopLength / fs) * 1000, 1)} ms (recouvrement ${fmt((1 - stft.hopLength / stft.frameLength) * 100, 0)} %)`],
              ['N (FFT)', `${stft.fftSize} → Δf = ${fmtHz(fs / stft.fftSize)}`],
              ['Trames × raies', `${fmtInt(stft.numFrames)} × ${stft.numBins}`],
            ]}
          />
          <T variant="small">Affichage réduit à au plus 200 × 128 cellules (maximum de chaque bloc) ; la lecture sous le curseur utilise la matrice complète.</T>
        </View>
      ) : (
        <Loading label="Calcul du spectrogramme…" />
      )}
      <Theory>
        <T variant="muted">
          La parole change sans cesse : une seule FFT de tout l’enregistrement mélange toutes les syllabes. La STFT découpe le signal
          en trames courtes (20 à 30 ms, durée pendant laquelle le conduit vocal est presque stable), qui se chevauchent pour ne rien
          perdre aux bords des fenêtres, et calcule une FFT par trame. Trame longue : meilleure résolution en fréquence, moins bonne en
          temps ; trame courte : l’inverse.
        </T>
        <Formula
          expr="X(m,k) = Σ_n x[n] · w[n − mH] · e^(−j2πkn/N)"
          symbols={[
            ['m', 'indice de la trame (temps t = m·H/fs)'],
            ['k', 'indice de fréquence, f = k·fs/N'],
            ['w', 'fenêtre (Hann, Hamming ou rectangulaire) de longueur égale à la trame'],
            ['H', 'pas entre deux trames (hop), en échantillons'],
            ['N', 'taille de la FFT de chaque trame'],
            ['|X(m,k)|²', 'puissance affichée en dB : 10·log10(|X|² + ε)'],
          ]}
        />
      </Theory>
    </View>
  );
}


export function MelSection({ s }: { s: RecitationSession }) {
  const x = s.preprocess.asrInput;
  const fs = s.preprocess.asrSampleRate;
  const [nMels, setNMels] = useState(80);
  const { value, pending, error } = useDeferred(() => {
    const stft = computeStft(x, fs, { frameLength: 400, hopLength: 160, window: 'hann' });
    return { stft, mel: computeMel(stft, { nMels, fMin: 0, fMax: fs / 2 }) };
  }, [x, fs, nMels]);

  return (
    <View style={{ gap: Space.md }}>
      <Notice tone="warning" title="Analyse indépendante">
        Le modèle calcule ses propres caractéristiques à l’intérieur du graphe ONNX ; cette vue n’est pas son entrée exacte.
      </Notice>
      <Segmented label="Nombre de bandes Mel" options={[40, 64, 80].map((v) => ({ value: v, label: String(v) }))} value={nMels} onChange={setNMels} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {value ? (
        <View style={{ opacity: pending ? 0.5 : 1, gap: Space.md }}>
          <T variant="label">Banc de filtres</T>
          <MelFilterBankChart
            weights={value.mel.filterBank}
            nMels={value.mel.nMels}
            numBins={value.mel.numBins}
            sampleRate={fs}
            centerFreqsHz={value.mel.centerFreqsHz}
          />
          <T variant="label">Énergies log-Mel</T>
          <LogMelChart mel={value.mel} timesS={value.stft.timesS} />
          <KV
            rows={[
              ['Bandes Mel', String(value.mel.nMels)],
              ['Trames', `${fmtInt(value.mel.numFrames)} (trame 25 ms, pas 10 ms, Hann)`],
              ['fMin – fMax', `${fmtHz(value.mel.fMinHz)} – ${fmtHz(value.mel.fMaxHz)}`],
            ]}
          />
        </View>
      ) : (
        <Loading label="Calcul des bandes Mel…" />
      )}
      <Theory>
        <T variant="muted">
          L’oreille distingue bien les graves et de moins en moins les aigus. L’échelle Mel imite cette perception : les filtres
          triangulaires sont serrés en basse fréquence et larges en haute fréquence. On somme la puissance du spectrogramme sous chaque
          filtre, puis on prend le logarithme (la sonie perçue est à peu près logarithmique). Les modèles de reconnaissance vocale
          utilisent en général ce type de représentation.
        </T>
        <Formula
          expr="mel(f) = 2595 · log10(1 + f/700) ;   E(m,i) = log10( Σ_k H_i[k] · |X(m,k)|² + ε )"
          symbols={[
            ['f', 'fréquence en Hz'],
            ['H_i[k]', 'poids du filtre triangulaire i sur la raie k'],
            ['E(m,i)', 'énergie log de la bande i dans la trame m'],
          ]}
        />
      </Theory>
    </View>
  );
}

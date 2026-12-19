import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { editDistanceMatrix } from '@/src/core/alignment';
import type { AsrResult, ModelInfo, RecitationSession } from '@/src/core/contracts';
import { getAsrService } from '@/src/platform/asr';
import type { SessionExtras } from '@/src/state/session';
import { ArabicText, Formula, KV, Notice, Row, T, Theory } from '@/src/ui/components/primitives';
import { fmt, fmtBytes, fmtMs } from '@/src/ui/format';


const PIPELINE = [
  'signal 16 kHz',
  'extraction de caractéristiques (dans le modèle)',
  'réseau FastConformer',
  'log-probabilités [T × 1025]',
  'décodage CTC glouton',
  'texte',
];

function currentModelInfo(extras?: SessionExtras): ModelInfo | null {
  if (extras?.modelInfo) return extras.modelInfo;
  try {
    const st = getAsrService().state;
    return st.status === 'ready' ? st.info : null;
  } catch {
    return null;
  }
}

export function AiSection({ s, extras }: { s: RecitationSession; extras?: SessionExtras }) {
  const { c, fonts } = useTheme();
  const info = currentModelInfo(extras);
  return (
    <View style={{ gap: Space.md }}>
      {info ? (
        <KV
          rows={[
            ['Modèle', info.name],
            ['Architecture', info.architecture],
            ['Fichier', info.fileName],
            ['Taille du fichier', fmtBytes(info.sizeBytes)],
            ['Moteur d’exécution', info.provider],
            ['Temps de chargement', fmtMs(info.loadMs)],
            ['Vocabulaire (dont blank)', `${info.vocabSize} (blank = ${info.blankId})`],
            ['Temps d’inférence (cet enregistrement)', fmtMs(s.asr?.inferenceMs)],
          ]}
        />
      ) : (
        <Notice tone="info">Le modèle n’a pas encore été chargé dans cette session : ses informations apparaîtront après une reconnaissance.</Notice>
      )}
      <T variant="label">Chaîne de traitement</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }} accessibilityLabel={PIPELINE.join(', puis ')}>
        {PIPELINE.map((p, i) => (
          <React.Fragment key={p}>
            <View style={{ borderWidth: 1, borderColor: i === 2 ? c.primary : c.border, backgroundColor: i === 2 ? c.primarySoft : c.surfaceAlt, borderRadius: Radius.sm, paddingHorizontal: 8, paddingVertical: 6 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12.5, color: c.text }}>{p}</Text>
            </View>
            {i < PIPELINE.length - 1 ? <Ionicons name="arrow-forward" size={14} color={c.textFaint} /> : null}
          </React.Fragment>
        ))}
      </View>
      {s.asr ? <CtcView asr={s.asr} /> : <Notice tone="info">{s.asrError ? `Pas de sortie du modèle : ${s.asrError}` : 'Pas encore de sortie du modèle pour cet enregistrement.'}</Notice>}
      <Theory>
        <T variant="muted">
          Le FastConformer combine des convolutions (motifs locaux du son) et de l’auto-attention (contexte sur tout l’énoncé). Il
          réduit d’abord la cadence temporelle (sous-échantillonnage), puis produit pour chaque trame de sortie une distribution de
          probabilité sur 1024 pièces de mots + le symbole vide « blank ». Le décodage CTC glouton prend la pièce la plus probable
          de chaque trame, fusionne les répétitions consécutives, puis supprime les blanks.
        </T>
        <Formula
          expr="ŷ_t = argmax_v log p(v | x, t) ;   texte = B(ŷ_1 … ŷ_T)"
          symbols={[
            ['t', 'indice de trame de sortie (T trames au total)'],
            ['v', 'pièce du vocabulaire (ou blank ∅)'],
            ['B', 'règle CTC : fusionner les répétitions, puis retirer ∅'],
          ]}
        />
      </Theory>
    </View>
  );
}

const MAX_FRAMES = 600;

function CtcView({ asr }: { asr: AsrResult }) {
  const { c, fonts } = useTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const frames = asr.frameArgmax.slice(0, MAX_FRAMES);
  const piece = (id: number) => (id === asr.blankId ? '∅' : (asr.pieces[id] ?? `#${id}`));
  const emitted = useMemo(() => {
    const out: { frame: number; id: number }[] = [];
    let prev = -1;
    frames.forEach((f, i) => {
      if (f.id !== prev && f.id !== asr.blankId) out.push({ frame: i, id: f.id });
      prev = f.id;
    });
    return out;
  }, [frames, asr.blankId]);
  const blanks = frames.filter((f) => f.id === asr.blankId).length;
  const p = picked != null ? frames[picked] : null;

  return (
    <View style={{ gap: Space.sm }}>
      <T variant="label">Décodage CTC, trame par trame</T>
      <T variant="small">
        {asr.timeSteps} trames de sortie, {fmt(asr.msPerFrame, 1)} ms par trame (mesuré : durée / T) · {blanks} blanks · {emitted.length} pièces émises
        {asr.frameArgmax.length > MAX_FRAMES ? ` · affichage limité aux ${MAX_FRAMES} premières trames` : ''}
      </T>
      <ScrollView horizontal contentContainerStyle={{ paddingVertical: 4 }}>
        <View style={{ flexDirection: 'row' }}>
          {frames.map((f, i) => {
            const blank = f.id === asr.blankId;
            const repeat = i > 0 && frames[i - 1].id === f.id && !blank;
            const emit = !blank && !repeat;
            return (
              <Pressable
                key={i}
                onPress={() => setPicked(i)}
                accessibilityRole="button"
                accessibilityLabel={`Trame ${i}, ${blank ? 'blank' : piece(f.id)}${repeat ? ', répétition' : ''}`}
                style={{ width: 34, alignItems: 'center', gap: 2 }}>
                <Text style={{ fontFamily: fonts.mono, fontSize: 9, color: c.textFaint, height: 12 }}>{i % 10 === 0 ? i : ''}</Text>
                <View
                  style={{
                    width: 32,
                    height: 40,
                    borderRadius: 4,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: emit ? c.primary : repeat ? c.primarySoft : c.surfaceAlt,
                    borderWidth: picked === i ? 2 : 0,
                    borderColor: c.gold,
                  }}>
                  <Text numberOfLines={1} style={{ fontSize: blank ? 14 : 13, color: emit ? c.onPrimary : blank ? c.textFaint : c.text, fontFamily: blank ? fonts.regular : fonts.quran }}>
                    {piece(f.id)}
                  </Text>
                </View>
                <Text style={{ fontSize: 9, color: emit ? c.primary : c.textFaint, fontFamily: fonts.mono }}>{emit ? '↓' : repeat ? '=' : '·'}</Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
      <Row wrap gap={Space.md}>
        <Legend color={c.primary} label="nouvelle pièce (émise)" />
        <Legend color={c.primarySoft} label="répétition (fusionnée)" />
        <Legend color={c.surfaceAlt} label="∅ blank (supprimé)" />
      </Row>
      {p && picked != null ? (
        <T variant="monoSmall">
          trame {picked} · t ≈ {fmt((picked * asr.msPerFrame) / 1000, 2)} s · id {p.id} · « {piece(p.id)} » · log p = {fmt(p.logprob, 3)} (p = {fmt(Math.exp(p.logprob), 3)})
        </T>
      ) : (
        <T variant="small">Touchez une trame pour lire son jeton argmax et sa log-probabilité.</T>
      )}
      <T variant="label">Pièces émises après fusion et suppression des blanks</T>
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 4 }}>
        {emitted.map((e, i) => (
          <View key={i} style={{ borderWidth: 1, borderColor: c.border, borderRadius: 4, paddingHorizontal: 5 }}>
            <Text style={{ fontFamily: fonts.quran, fontSize: 16, lineHeight: 30, color: c.text }}>{piece(e.id)}</Text>
          </View>
        ))}
      </View>
      <T variant="label">Texte décodé</T>
      <ArabicText size={22}>{asr.text || '—'}</ArabicText>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: color }} />
      <T variant="small">{label}</T>
    </Row>
  );
}


const MAX_WORDS = 20;

/** Backtrace of the Levenshtein matrix: list of [i, j] cells on one optimal path. */
function backtrace(D: number[][], a: string[], b: string[]): Set<string> {
  const path = new Set<string>();
  let i = a.length;
  let j = b.length;
  path.add(`${i},${j}`);
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && D[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1) === D[i][j]) {
      i--;
      j--;
    } else if (i > 0 && D[i - 1][j] + 1 === D[i][j]) {
      i--;
    } else if (j > 0) {
      j--;
    } else {
      i--;
    }
    path.add(`${i},${j}`);
  }
  return path;
}

export function AlignmentSection({ s }: { s: RecitationSession }) {
  const { c, fonts } = useTheme();
  const al = s.alignment;
  const data = useMemo(() => {
    if (!al) return null;
    const a = al.normalizedExpected.slice(0, MAX_WORDS);
    const b = al.normalizedRecognized.slice(0, MAX_WORDS);
    let D: number[][];
    try {
      D = editDistanceMatrix(a, b);
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
    return { a, b, D, path: backtrace(D, a, b) };
  }, [al]);

  if (!al) return <Notice tone="info">L’alignement apparaît après une reconnaissance réussie.</Notice>;
  const truncated = al.normalizedExpected.length > MAX_WORDS || al.normalizedRecognized.length > MAX_WORDS;
  const S = al.counts.substitute;
  const Dn = al.counts.delete;
  const I = al.counts.insert;
  const cell = 34;

  return (
    <View style={{ gap: Space.md }}>
      <Row wrap gap={Space.lg} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, minWidth: 220 }}>
          <T variant="label">Attendu (normalisé)</T>
          <ArabicText size={20}>{al.normalizedExpected.join(' ')}</ArabicText>
        </View>
        <View style={{ flex: 1, minWidth: 220 }}>
          <T variant="label">Reconnu (normalisé)</T>
          <ArabicText size={20}>{al.normalizedRecognized.join(' ') || '—'}</ArabicText>
        </View>
      </Row>

      <T variant="label">Matrice de distance d’édition D(i, j)</T>
      {data && 'error' in data ? (
        <Notice tone="danger">{data.error}</Notice>
      ) : data ? (
        <>
          <T variant="small">
            Ligne i = i premiers mots attendus, colonne j = j premiers mots reconnus. Les cases dorées forment un chemin optimal
            (diagonale = correct ou substitution, ↓ = mot manquant, → = mot en trop).
            {truncated ? ` Limité aux ${MAX_WORDS} premiers mots.` : ''}
          </T>
          <ScrollView horizontal>
            <View>
              <View style={{ flexDirection: 'row' }}>
                <View style={{ width: 110, height: cell }} />
                {['ε', ...data.b].map((w, j) => (
                  <View key={j} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 10, color: c.textMuted }}>{j === 0 ? 'ε' : j}</Text>
                  </View>
                ))}
              </View>
              {data.D.map((row, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 110, height: cell, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, paddingRight: 6 }}>
                    <Text numberOfLines={1} style={{ fontFamily: fonts.quran, fontSize: 14, color: c.text, flexShrink: 1 }}>
                      {i === 0 ? '' : data.a[i - 1]}
                    </Text>
                    <Text style={{ fontFamily: fonts.mono, fontSize: 10, color: c.textMuted }}>{i === 0 ? 'ε' : i}</Text>
                  </View>
                  {row.map((v, j) => {
                    const on = data.path.has(`${i},${j}`);
                    return (
                      <View
                        key={j}
                        style={{
                          width: cell,
                          height: cell,
                          alignItems: 'center',
                          justifyContent: 'center',
                          borderWidth: 0.5,
                          borderColor: c.border,
                          backgroundColor: on ? c.goldSoft : 'transparent',
                        }}>
                        <Text style={{ fontFamily: fonts.mono, fontSize: 12, color: on ? c.text : c.textMuted, fontWeight: on ? '700' : '400' }}>{v}</Text>
                      </View>
                    );
                  })}
                </View>
              ))}
              <T variant="small" style={{ marginTop: 6 }}>
                Mots reconnus : {data.b.map((w, j) => `${j + 1}=${w}`).join('  ')}
              </T>
            </View>
          </ScrollView>
        </>
      ) : null}

      <KV
        rows={[
          ['S (substitutions)', String(S)],
          ['D (mots manquants)', String(Dn)],
          ['I (mots en trop)', String(I)],
          ['N (mots attendus)', String(al.expectedCount)],
        ]}
      />
      <Theory>
        <T variant="muted">
          On cherche le plus petit nombre d’opérations (substituer, supprimer, insérer un mot) qui transforme le texte attendu en
          texte reconnu. La programmation dynamique remplit la matrice case par case ; la dernière case est la distance, et le chemin
          retrouvé à rebours donne l’alignement mot à mot. Les deux textes sont d’abord normalisés (diacritiques et variantes de
          lettres retirés) : on compare des mots, pas la prononciation.
        </T>
        <Formula
          expr="D(i,j) = min( D(i−1,j) + 1,  D(i,j−1) + 1,  D(i−1,j−1) + [a_i ≠ b_j] )"
          symbols={[
            ['D(i,0) = i, D(0,j) = j', 'conditions initiales'],
            ['[a_i ≠ b_j]', 'vaut 1 si les mots diffèrent, 0 sinon'],
          ]}
        />
      </Theory>
    </View>
  );
}

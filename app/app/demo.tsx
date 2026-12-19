import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import { Radius, Space } from '@/constants/theme';
import { useLayout, useTheme } from '@/hooks/use-theme';
import { Button, IconName, KV, Row, Screen, T } from '@/src/ui/components/primitives';

type Step = {
  title: string;
  icon: IconName;
  text: string[];
  facts?: [string, string][];
  illustration?: React.ReactNode;
};

function Chips({ items, highlight }: { items: string[]; highlight?: number }) {
  const { c, fonts } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
      {items.map((p, i) => (
        <React.Fragment key={`${p}-${i}`}>
          <View
            style={{
              borderWidth: 1,
              borderColor: i === highlight ? c.primary : c.border,
              backgroundColor: i === highlight ? c.primarySoft : c.surfaceAlt,
              borderRadius: Radius.sm,
              paddingHorizontal: 8,
              paddingVertical: 5,
            }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: c.text }}>{p}</Text>
          </View>
          {i < items.length - 1 ? <Ionicons name="arrow-forward" size={14} color={c.textFaint} /> : null}
        </React.Fragment>
      ))}
    </View>
  );
}

function CtcExample() {
  const { c, fonts } = useTheme();
  const frames = ['a', 'a', '∅', 'b', '∅', '∅', 'b', 'c', 'c'];
  const cell = (t: string, i: number) => (
    <View
      key={i}
      style={{
        width: 30,
        height: 30,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 4,
        borderWidth: 1,
        borderColor: t === '∅' ? c.border : c.gold,
        backgroundColor: t === '∅' ? c.surfaceAlt : c.goldSoft,
      }}>
      <Text style={{ fontFamily: fonts.semibold, color: t === '∅' ? c.textFaint : c.text }}>{t}</Text>
    </View>
  );
  return (
    <View style={{ gap: Space.xs }}>
      <T variant="small">Exemple schématique, une case par trame de 80 ms (∅ = blank) :</T>
      <Row wrap gap={4}>
        {frames.map(cell)}
        <Ionicons name="arrow-forward" size={16} color={c.textMuted} style={{ marginHorizontal: 6 }} />
        <T style={{ fontFamily: fonts.semibold, fontSize: 18 }}>a b b c</T>
      </Row>
      <T variant="small">
        Les répétitions collées sont fusionnées (a a → a), puis les blanks sont retirés. Le blank sert à séparer deux lettres
        identiques qui se suivent vraiment (b ∅ b → b b).
      </T>
    </View>
  );
}

const STEPS: Step[] = [
  {
    title: 'Écoute',
    icon: 'mic-outline',
    text: [
      'Le navigateur donne accès au micro (Web Audio API). Le son arrive par petits blocs de nombres à virgule, en général 48 000 échantillons par seconde.',
      'Pendant l’enregistrement, l’application affiche la forme d’onde et le niveau sonore en direct. On peut réciter un verset ou tout un passage d’un seul trait.',
    ],
    facts: [
      ['Source', 'Micro du navigateur'],
      ['Fréquence habituelle', '48 kHz'],
      ['Format', 'float32, entre −1 et 1'],
    ],
  },
  {
    title: 'Prétraitement',
    icon: 'options-outline',
    text: [
      'Le modèle attend un signal mono à 16 kHz. L’application mélange les canaux en mono, puis rééchantillonne de 48 kHz à 16 kHz avec un filtre passe-bas (polyphase, fenêtre de Kaiser) qui retire les fréquences au-dessus de 8 kHz pour éviter le repliement. La composante continue est ensuite retirée.',
      'Avant d’aller plus loin, l’enregistrement est vérifié : il ne doit être ni vide, ni trop court (moins de 0,5 s), ni silencieux, ni saturé. Au-delà de 25 s, il est coupé au moment le plus calme, en général une respiration entre deux versets.',
    ],
    illustration: <Chips items={['48 kHz stéréo', 'mono', 'filtre anti-repliement', '16 kHz', 'sans composante continue']} highlight={3} />,
  },
  {
    title: 'Modèle de reconnaissance',
    icon: 'hardware-chip-outline',
    text: [
      'Nous utilisons Tilawi FastConformer, un modèle publié en licence libre (CC-BY-4.0). C’est une version ajustée pour la récitation du modèle arabe de NVIDIA. Nous ne l’avons pas entraîné nous-mêmes.',
      'Le modèle est un fichier ONNX de 88 Mo. Il est téléchargé une seule fois, puis exécuté directement dans le navigateur par onnxruntime-web (WebAssembly) : aucune voix n’est envoyée à un serveur.',
      'On lui donne le signal brut à 16 kHz. Il calcule lui-même son spectrogramme Mel, le fait passer dans ses couches Conformer (convolutions et attention), et rend, toutes les 80 ms environ, une probabilité pour chacun de ses 1 025 symboles : 1 024 morceaux de mots arabes et un symbole « blank ».',
    ],
    facts: [
      ['Nom', 'Tilawi FastConformer (Hugging Face)'],
      ['Base', 'NVIDIA stt_ar_fastconformer_hybrid_large_pcd_v1.0'],
      ['Architecture', 'FastConformer, sortie CTC'],
      ['Fichier', 'ONNX, 88 Mo, poids int4 / int8'],
      ['Entrée', 'signal mono 16 kHz'],
      ['Sortie', 'probabilités : T trames × 1 025 symboles'],
      ['Exécution', 'onnxruntime-web, dans le navigateur'],
    ],
    illustration: <Chips items={['signal 16 kHz', 'Mel (dans le modèle)', 'FastConformer', 'T × 1 025 probabilités']} highlight={2} />,
  },
  {
    title: 'Décodage CTC',
    icon: 'git-merge-outline',
    text: [
      'Pour chaque trame, on garde le symbole le plus probable. On fusionne les symboles répétés, on retire les blanks, puis on recolle les morceaux de mots pour obtenir le texte reconnu.',
    ],
    illustration: <CtcExample />,
  },
  {
    title: 'Comparaison avec le texte',
    icon: 'git-compare-outline',
    text: [
      'Le texte reconnu et le texte original (Tanzil) sont normalisés : on retire les voyelles et on unifie les variantes de lettres, pour comparer des mots et pas des signes.',
      'Ensuite, la distance de Levenshtein trouve le plus petit nombre de changements (remplacer, supprimer ou ajouter un mot) pour passer d’un texte à l’autre. Ce chemin donne, mot par mot, ce qui a été reconnu. Pour un passage, tous les versets sont comparés d’un coup, puis le score est donné verset par verset.',
    ],
  },
  {
    title: 'Résultat',
    icon: 'checkmark-done-outline',
    text: [
      'Chaque mot du texte original prend une couleur : vert s’il a été reconnu, rouge s’il est différent, rouge souligné s’il manque. L’application compte les mots corrects, manquants, différents et en trop.',
    ],
  },
];

export default function Demo() {
  const { c, fonts } = useTheme();
  const { isWide } = useLayout();
  return (
    <Screen maxWidth={860}>
      <View style={{ gap: Space.sm, paddingTop: Space.sm }}>
        <T variant="title" accessibilityRole="header">
          Comment fonctionne l’application
        </T>
        <T variant="muted">De la voix au mot coloré, en six étapes. Tout se passe sur l’appareil.</T>
        <Chips items={STEPS.map((s) => s.title)} />
      </View>

      <View>
        {STEPS.map((step, i) => {
          const last = i === STEPS.length - 1;
          const isModel = step.icon === 'hardware-chip-outline';
          return (
            <View key={step.title} style={{ flexDirection: 'row', gap: Space.lg }}>
              <View style={{ alignItems: 'center', width: 40 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isModel ? c.primary : c.surface,
                    borderWidth: 1.5,
                    borderColor: isModel ? c.primary : c.gold,
                  }}>
                  <Text style={{ fontFamily: fonts.displayBold, fontSize: 18, color: isModel ? c.onPrimary : c.gold }}>{i + 1}</Text>
                </View>
                {!last && <View style={{ flex: 1, width: 1.5, backgroundColor: c.border, marginVertical: 4 }} />}
              </View>
              <View style={{ flex: 1, gap: Space.sm, paddingBottom: last ? 0 : Space.xl }}>
                <Row gap={Space.sm} style={{ minHeight: 40 }}>
                  <Ionicons name={step.icon} size={20} color={c.primary} />
                  <T variant="h2">{step.title}</T>
                </Row>
                {step.text.map((t, k) => (
                  <T key={k} style={{ maxWidth: 640 }}>
                    {t}
                  </T>
                ))}
                {step.illustration}
                {step.facts && (
                  <View
                    style={{
                      borderRadius: Radius.md,
                      borderWidth: 1,
                      borderColor: isModel ? c.primary : c.border,
                      backgroundColor: c.surface,
                      paddingHorizontal: Space.md,
                      paddingVertical: Space.xs,
                      maxWidth: isWide ? 560 : undefined,
                    }}>
                    <KV rows={step.facts} />
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </View>

      <Row wrap gap={Space.sm}>
        <Button
          title="Essayer avec Al-Fâtiha 1:1"
          icon="mic-outline"
          onPress={() => router.push({ pathname: '/recite/[surah]/[ayah]', params: { surah: '1', ayah: '1' } })}
        />
        <Button title="Ouvrir le laboratoire audio" icon="pulse-outline" variant="secondary" onPress={() => router.push('/lab')} />
      </Row>
    </Screen>
  );
}

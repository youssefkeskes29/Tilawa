import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useSessions } from '@/src/state/session';
import { Button, Notice, Panel, Screen, T } from '@/src/ui/components/primitives';

function Link({ href, children }: { href: string; children: string }) {
  const { c, fonts } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={children}
      onPress={() => (Platform.OS === 'web' ? window.open(href, '_blank', 'noopener') : WebBrowser.openBrowserAsync(href))}
      style={{ minHeight: 32, justifyContent: 'center' }}>
      <Text style={{ color: c.primary, fontFamily: fonts.medium, textDecorationLine: 'underline', fontSize: 14.5 }}>{children}</Text>
    </Pressable>
  );
}

export default function About() {
  const { sessions, clearSessions } = useSessions();
  const [confirm, setConfirm] = useState(false);
  const [cleared, setCleared] = useState(false);

  return (
    <Screen maxWidth={720}>
      <Panel tone="open">
        <T variant="h2">Texte du Coran</T>
        <T>Texte du Coran : Tanzil Project — tanzil.net</T>
        <T variant="muted">Texte uthmani affiché tel que fourni par Tanzil, sans modification.</T>
        <Link href="https://tanzil.net">tanzil.net</Link>
      </Panel>

      <Panel tone="open">
        <T variant="h2">Modèle de reconnaissance vocale</T>
        <T>Tilawi FastConformer (CTC), par Muhammed Durakovic — licence CC-BY-4.0.</T>
        <T variant="muted">
          Affiné à partir de NVIDIA stt_ar_fastconformer_hybrid_large_pcd_v1.0 (licence CC-BY-4.0). Le modèle s’exécute sur
          l’appareil (ONNX Runtime).
        </T>
        <Link href="https://creativecommons.org/licenses/by/4.0/">Licence CC-BY-4.0</Link>
      </Panel>

      <Panel tone="open">
        <T variant="h2">Confidentialité</T>
        <T>
          L’audio reste sur l’appareil : la reconnaissance est faite localement et rien n’est envoyé à un serveur. Les enregistrements
          sont gardés uniquement en mémoire et disparaissent à la fermeture de l’application.
        </T>
        <T variant="muted">
          {sessions.length === 0 ? 'Aucun enregistrement en mémoire.' : `${sessions.length} enregistrement${sessions.length > 1 ? 's' : ''} en mémoire.`}
        </T>
        {cleared && sessions.length === 0 ? <Notice tone="success">Vos enregistrements ont été supprimés.</Notice> : null}
        {!confirm ? (
          <Button
            title="Supprimer mes enregistrements"
            icon="trash-outline"
            variant="danger"
            disabled={sessions.length === 0}
            onPress={() => setConfirm(true)}
          />
        ) : (
          <Panel tone="alt">
            <T>Supprimer définitivement {sessions.length} enregistrement(s) et leurs résultats ?</T>
            <Button
              title="Oui, supprimer"
              variant="danger"
              icon="trash"
              onPress={() => {
                clearSessions();
                setConfirm(false);
                setCleared(true);
              }}
            />
            <Button title="Annuler" variant="ghost" onPress={() => setConfirm(false)} />
          </Panel>
        )}
      </Panel>

      <Panel tone="open">
        <T variant="h2">Limites</T>
        <T variant="muted">
          La comparaison porte sur le texte reconnu par l’IA. Elle ne juge ni le tajwid ni la prononciation ; un mot rouge peut aussi
          être une erreur du modèle.
        </T>
      </Panel>
      <Button title="Retour à l’accueil" variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}

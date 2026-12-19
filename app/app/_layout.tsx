import { Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';
import { AmiriQuran_400Regular } from '@expo-google-fonts/amiri-quran';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useTheme } from '@/hooks/use-theme';
import { PreferencesProvider } from '@/src/state/preferences';
import { QuranProvider } from '@/src/state/quran';
import { SessionProvider } from '@/src/state/session';
import { Backdrop } from '@/src/ui/alive/Backdrop';
import { Cursor } from '@/src/ui/alive/Cursor';
import { IconButton } from '@/src/ui/components/primitives';

export default function RootLayout() {
  return (
    <PreferencesProvider>
      <ThemedApp />
    </PreferencesProvider>
  );
}

function ThemedApp() {
  const { scheme, c, fonts } = useTheme();
  const [loaded, error] = useFonts({
    AmiriQuran_400Regular,
    Amiri_400Regular,
    Amiri_700Bold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, primary: c.primary, background: 'transparent', card: 'transparent', text: c.text, border: 'transparent' },
  };

  if (!loaded && !error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  return (
    <SafeAreaProvider style={{ backgroundColor: c.bg }}>
      <Backdrop />
      <ThemeProvider value={navTheme}>
        <QuranProvider>
          <SessionProvider>
            <Stack
              screenOptions={{
                headerStyle: { backgroundColor: 'transparent' },
                headerTintColor: c.primary,
                headerTitleStyle: { fontFamily: fonts.display, color: c.text, fontSize: 18 },
                headerShadowVisible: false,
                headerBackTitle: 'Retour',
                contentStyle: { backgroundColor: 'transparent' },
                animation: 'fade_from_bottom',
                headerRight: () => (
                  <IconButton icon="options-outline" accessibilityLabel="Options" onPress={() => router.push('/options')} />
                ),
              }}>
              <Stack.Screen name="index" options={{ title: 'Quran Audio', headerShown: false }} />
              <Stack.Screen name="surahs" options={{ title: 'Sourates' }} />
              <Stack.Screen name="surah/[surah]" options={{ title: 'Versets' }} />
              <Stack.Screen name="recite/[surah]/[ayah]" options={{ title: 'Récitation' }} />
              <Stack.Screen name="results/[id]" options={{ title: 'Résultat' }} />
              <Stack.Screen name="lab" options={{ title: 'Laboratoire audio' }} />
              <Stack.Screen name="demo" options={{ title: 'Démo' }} />
              <Stack.Screen name="options" options={{ title: 'Options', headerRight: () => null }} />
              <Stack.Screen name="about" options={{ title: 'À propos' }} />
            </Stack>
            <Cursor />
            <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
          </SessionProvider>
        </QuranProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

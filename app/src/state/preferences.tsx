import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';
export type QuranSize = 'normal' | 'large' | 'xlarge';

export const QURAN_SCALE: Record<QuranSize, number> = { normal: 1, large: 1.2, xlarge: 1.4 };

interface Preferences {
  themeMode: ThemeMode;
  quranSize: QuranSize;
  setThemeMode: (m: ThemeMode) => void;
  setQuranSize: (s: QuranSize) => void;
}

const KEY = 'quran-audio:prefs';
const DEFAULTS = { themeMode: 'dark' as ThemeMode, quranSize: 'normal' as QuranSize };

function readStored(): typeof DEFAULTS {
  if (Platform.OS !== 'web') return DEFAULTS;
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

const Ctx = createContext<Preferences>({ ...DEFAULTS, setThemeMode: () => {}, setQuranSize: () => {} });

export function PreferencesProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState(DEFAULTS);

  useEffect(() => setPrefs(readStored()), []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(prefs));
    } catch {}
  }, [prefs]);

  const setThemeMode = useCallback((themeMode: ThemeMode) => setPrefs((p) => ({ ...p, themeMode })), []);
  const setQuranSize = useCallback((quranSize: QuranSize) => setPrefs((p) => ({ ...p, quranSize })), []);

  const value = useMemo(() => ({ ...prefs, setThemeMode, setQuranSize }), [prefs, setThemeMode, setQuranSize]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const usePreferences = () => useContext(Ctx);

import { Platform, useWindowDimensions } from 'react-native';

import { Colors, Fonts, MaxContentWidth, Palette, WideBreakpoint } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { QURAN_SCALE, usePreferences } from '@/src/state/preferences';

export interface Theme {
  scheme: 'light' | 'dark';
  c: Palette;
  fonts: typeof Fonts & { mono: string };
  quranScale: number;
}

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Consolas, monospace' })!;

export function useTheme(): Theme {
  const system = useColorScheme();
  const { themeMode, quranSize } = usePreferences();
  const scheme = themeMode === 'system' ? (system === 'dark' ? 'dark' : 'light') : themeMode;
  return { scheme, c: Colors[scheme], fonts: { ...Fonts, mono }, quranScale: QURAN_SCALE[quranSize] };
}

export function useLayout() {
  const { width } = useWindowDimensions();
  return {
    width,
    isWide: width >= WideBreakpoint,
    contentWidth: Math.min(width, width >= WideBreakpoint ? 1280 : MaxContentWidth),
  };
}

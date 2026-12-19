import { Platform } from 'react-native';

type FxFlag = 'magnetic' | 'tilt' | 'foil' | 'foiltext' | 'glow';

/** Data attributes read by Cursor.web.tsx. No-op on native. */
export function fx(...flags: FxFlag[]): object {
  if (Platform.OS !== 'web') return {};
  const dataSet: Record<string, string> = {};
  for (const f of flags) dataSet[f] = '';
  return { dataSet };
}

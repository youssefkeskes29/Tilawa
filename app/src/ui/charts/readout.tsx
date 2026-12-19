import React from 'react';
import { Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/** One-line value readout shown above a chart (value under the cursor / finger). */
export function Readout({ items }: { items: [string, string][] }) {
  const { c, fonts } = useTheme();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, minHeight: 20, alignItems: 'center', paddingLeft: 4, marginBottom: 2 }}>
      {items.map(([k, v], i) => (
        <Text key={i} style={{ fontFamily: fonts.mono, fontSize: 11.5, color: c.textMuted }}>
          {k ? <Text style={{ color: c.textFaint }}>{k} = </Text> : null}
          <Text style={{ color: k ? c.text : c.textMuted }}>{v}</Text>
        </Text>
      ))}
    </View>
  );
}

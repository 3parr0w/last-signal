import { Text, View } from 'react-native';

import { colors } from '@/theme/colors';

interface StarRowProps {
  readonly stars: number;
  readonly size?: number;
  readonly gap?: number;
}

/** Three-star result, readable by shape/position even when cyan is hard to distinguish. */
export function StarRow({ stars, size = 18, gap = 4 }: StarRowProps) {
  const earned = Math.max(0, Math.min(3, Math.floor(stars)));
  return (
    <View style={{ flexDirection: 'row', gap }}>
      {[0, 1, 2].map((index) => (
        <Text
          key={index}
          style={{
            color: index < earned ? colors.powered : colors.border,
            fontSize: size,
            lineHeight: Math.ceil(size * 1.18),
          }}
        >
          ★
        </Text>
      ))}
    </View>
  );
}

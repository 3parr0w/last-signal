import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { colors } from '@/theme/colors';

interface SignalMarkProps {
  readonly width?: number;
}

/** Decorative logo: one live trace between a source and a receiver. */
export function SignalMark({ width = 260 }: SignalMarkProps) {
  const height = Math.round((width * 160) / 260);
  return (
    <Svg width={width} height={height} viewBox="0 0 260 160">
      <Circle cx="130" cy="80" r="64" fill="none" stroke={colors.border} strokeWidth="1" />
      <Circle
        cx="130"
        cy="80"
        r="47"
        fill="none"
        stroke={colors.poweredDim}
        strokeWidth="1"
        strokeDasharray="3 7"
      />
      <Path
        d="M14 80 H68 L88 48 H168 L190 112 H244"
        fill="none"
        stroke={colors.powered}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="14" cy="80" r="5" fill={colors.powered} />
      <Circle
        cx="244"
        cy="112"
        r="8"
        fill={colors.background}
        stroke={colors.powered}
        strokeWidth="2.5"
      />
      <Circle cx="244" cy="112" r="2.8" fill={colors.powered} />
      <Rect
        x="104"
        y="54"
        width="52"
        height="52"
        rx="16"
        fill={colors.surface}
        stroke={colors.poweredDim}
        strokeWidth="1.3"
      />
      <Path
        d="M116 83 H130 V68 M130 83 H145 V99"
        fill="none"
        stroke={colors.powered}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx="116" cy="83" r="3" fill={colors.powered} />
      <Circle cx="145" cy="99" r="3" fill={colors.powered} />
    </Svg>
  );
}

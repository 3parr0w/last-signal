/**
 * Single source of truth for the palette.
 *
 * The visual direction is fixed by the design plan: dark navy background, cyan for
 * anything powered by energy, orange for obstacles and warnings.
 *
 * Note for T3.1: "powered" and "inactive" must not be distinguishable by hue alone.
 * Pair the color change with a brightness/glow or shape change so the state survives
 * color-vision differences and bright sunlight.
 */
export const colors = {
  background: '#070B14',
  surface: '#0E1626',
  surfaceRaised: '#132033',
  poweredSurface: '#0D2835',
  border: '#1E2B42',

  text: '#E8EFFA',
  textMuted: '#7A8BA6',

  powered: '#35E0F2',
  poweredDim: '#17505C',
  inactive: '#22344D',

  obstacle: '#F5883C',
  warning: '#F5883C',
  success: '#6BE39B',
} as const;

export type ColorToken = keyof typeof colors;

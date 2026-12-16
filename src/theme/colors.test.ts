import { describe, expect, it } from 'vitest';

import { colors } from '@/theme/colors';

describe('theme colors', () => {
  it('defines every token as a 6-digit hex value', () => {
    for (const [token, value] of Object.entries(colors)) {
      expect(value, token).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('keeps powered and inactive visually separable', () => {
    expect(colors.powered).not.toBe(colors.inactive);
    expect(colors.background).not.toBe(colors.surface);
  });
});

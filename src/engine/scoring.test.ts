import { describe, expect, it } from 'vitest';

import { calculateStars } from '@/engine/scoring';

describe('calculateStars', () => {
  it('grants 3 stars at or below the optimal move count', () => {
    expect(calculateStars(0, 10, 8)).toBe(3);
    expect(calculateStars(7, 10, 8)).toBe(3);
    expect(calculateStars(8, 10, 8)).toBe(3);
  });

  it('grants 2 stars above optimal but within the recommended limit', () => {
    expect(calculateStars(9, 10, 8)).toBe(2);
    expect(calculateStars(10, 10, 8)).toBe(2);
  });

  it('grants 1 star above the recommended limit', () => {
    expect(calculateStars(11, 10, 8)).toBe(1);
    expect(calculateStars(50, 10, 8)).toBe(1);
  });

  it('prefers the optimal check when recommended is lower than optimal', () => {
    expect(calculateStars(8, 5, 8)).toBe(3);
    expect(calculateStars(9, 5, 8)).toBe(1);
  });

  it('handles a zero-tap optimal level', () => {
    expect(calculateStars(0, 0, 0)).toBe(3);
    expect(calculateStars(1, 0, 0)).toBe(1);
  });

  it('always returns one of 1, 2 or 3', () => {
    for (const moves of [0, 1, 5, 10, 11, 100]) {
      expect([1, 2, 3]).toContain(calculateStars(moves, 10, 8));
    }
  });
});

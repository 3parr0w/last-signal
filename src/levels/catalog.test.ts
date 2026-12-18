import { describe, expect, it } from 'vitest';

import { LEVEL_CATALOG, LEVEL_COUNT, getLevel } from '@/levels/catalog';

describe('generated level catalog', () => {
  it('has ids 1..100 in order and every entry passes runtime structural validation', () => {
    expect(LEVEL_COUNT).toBe(100);
    expect(LEVEL_CATALOG.map((entry) => entry.id)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );

    for (const entry of LEVEL_CATALOG) {
      expect(entry.result.ok, `level ${entry.id}`).toBe(true);
      if (entry.result.ok) {
        expect(entry.result.level.id, `level ${entry.id}`).toBe(entry.id);
        expect(entry.result.level.optimalMoves, `level ${entry.id}`).toBeGreaterThanOrEqual(1);
        expect(entry.result.level.recommendedMoves, `level ${entry.id}`).toBeGreaterThanOrEqual(
          entry.result.level.optimalMoves,
        );
      }
    }
  });

  it('looks up valid ids and returns undefined for unknown ids', () => {
    const first = getLevel(1);
    expect(first).toEqual(LEVEL_CATALOG[0]?.result);
    expect(first?.ok).toBe(true);
    if (first?.ok) expect(first.level.id).toBe(1);
    expect(getLevel(100)?.ok).toBe(true);
    expect(getLevel(0)).toBeUndefined();
    expect(getLevel(101)).toBeUndefined();
    expect(getLevel(1.5)).toBeUndefined();
  });
});

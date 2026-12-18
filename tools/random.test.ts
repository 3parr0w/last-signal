import { describe, expect, it } from 'vitest';

import { createSeededRng } from '@tools/random';

describe('createSeededRng', () => {
  it('is reproducible from the seed and differs across seeds', () => {
    const left = createSeededRng(12345);
    const right = createSeededRng(12345);
    const other = createSeededRng(54321);
    const leftValues = Array.from({ length: 8 }, () => left.next());
    const rightValues = Array.from({ length: 8 }, () => right.next());
    const otherValues = Array.from({ length: 8 }, () => other.next());

    expect(leftValues).toEqual(rightValues);
    expect(leftValues).not.toEqual(otherValues);
    expect(leftValues.every((value) => value >= 0 && value < 1)).toBe(true);
  });

  it('keeps integers inclusive, handles probability boundaries and rejects bad input', () => {
    const rng = createSeededRng(7);
    for (let i = 0; i < 100; i += 1) {
      const value = rng.int(2, 5);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThanOrEqual(5);
    }
    expect(rng.int(3, 3)).toBe(3);
    expect(Array.from({ length: 20 }, () => rng.chance(0))).toEqual(
      Array.from({ length: 20 }, () => false),
    );
    expect(Array.from({ length: 20 }, () => rng.chance(1))).toEqual(
      Array.from({ length: 20 }, () => true),
    );
    expect(() => rng.int(2, 1)).toThrow(RangeError);
    expect(() => rng.chance(1.1)).toThrow(RangeError);
    expect(() => rng.pick([])).toThrow(RangeError);
  });

  it('picks from non-empty arrays and shuffles a copy without mutating it', () => {
    const rng = createSeededRng(99);
    const items = [1, 2, 3, 4, 5];
    const expectedShuffle = createSeededRng(7).shuffle(items);
    expect(items).toContain(rng.pick(items));
    const shuffled = createSeededRng(7).shuffle(items);
    expect(items).toEqual([1, 2, 3, 4, 5]);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(items);
    expect(shuffled).toEqual(expectedShuffle);
  });
});

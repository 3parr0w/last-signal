/**
 * Small deterministic LCG used by the level generator. No wall clock or
 * `Math.random()`: the same seed always produces the same sequence (D-03).
 */
export interface SeededRng {
  /** Next float in [0, 1). */
  next(): number;
  /** Integer in the inclusive range [min, max]. */
  int(min: number, max: number): number;
  /** True with probability `probability` in [0, 1]. */
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

export function createSeededRng(seed: number): SeededRng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };

  const int = (min: number, max: number): number => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
      throw new RangeError(`invalid integer range [${min}, ${max}]`);
    }
    return min + Math.floor(next() * (max - min + 1));
  };

  const chance = (probability: number): boolean => {
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new RangeError(`probability must be between 0 and 1, got ${probability}`);
    }
    return next() < probability;
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) throw new RangeError('cannot pick from an empty array');
    return items[int(0, items.length - 1)] as T;
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i -= 1) {
      const j = int(0, i);
      [result[i], result[j]] = [result[j] as T, result[i] as T];
    }
    return result;
  };

  return { next, int, chance, pick, shuffle };
}

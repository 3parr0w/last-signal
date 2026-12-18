import { describe, expect, it } from 'vitest';

import {
  PROGRESS_VERSION,
  createEmptyProgress,
  firstUnfinishedLevel,
  getLevelProgress,
  mergeLevelCompletion,
  parseProgress,
  serializeProgress,
  summarizeProgress,
} from '@/store/progress';

describe('progress model', () => {
  it('round-trips valid data and falls back safely on missing/corrupt/unknown versions', () => {
    const empty = createEmptyProgress();
    expect(parseProgress(null)).toEqual(empty);
    expect(parseProgress('{not json')).toEqual(empty);
    expect(parseProgress(JSON.stringify({ ...empty, version: 99 }))).toEqual(empty);

    const progress = mergeLevelCompletion(empty, {
      levelId: 2,
      moves: 4,
      stars: 2,
      timeSeconds: 13,
    });
    expect(parseProgress(serializeProgress(progress))).toEqual(progress);
    expect(progress.version).toBe(PROGRESS_VERSION);
  });

  it('sanitizes individual saved entries and preserves a valid total time', () => {
    const raw = JSON.stringify({
      version: 1,
      totalTimeSeconds: 42,
      levels: {
        '1': { stars: 3, bestMoves: 2, bestTimeSeconds: 4 },
        '0': { stars: 3, bestMoves: 2, bestTimeSeconds: 4 },
        '101': { stars: 3, bestMoves: 2, bestTimeSeconds: 4 },
        '2': { stars: 4, bestMoves: 2, bestTimeSeconds: 4 },
        '3': { stars: 2, bestMoves: 0, bestTimeSeconds: 4 },
        '4': { stars: 2, bestMoves: 3, bestTimeSeconds: -1 },
      },
    });
    const parsed = parseProgress(raw);
    expect(Object.keys(parsed.levels)).toEqual(['1']);
    expect(getLevelProgress(parsed, 1)).toEqual({
      stars: 3,
      bestMoves: 2,
      bestTimeSeconds: 4,
    });
    expect(parsed.totalTimeSeconds).toBe(42);
    expect(
      parseProgress(JSON.stringify({ version: 1, levels: {}, totalTimeSeconds: -4 }))
        .totalTimeSeconds,
    ).toBe(0);
  });

  it('merges completions by keeping the best result and accumulating run time', () => {
    const empty = createEmptyProgress();
    const first = mergeLevelCompletion(empty, {
      levelId: 3,
      moves: 8,
      stars: 1,
      timeSeconds: 20,
    });
    expect(getLevelProgress(first, 3)).toEqual({
      stars: 1,
      bestMoves: 8,
      bestTimeSeconds: 20,
    });
    expect(first.totalTimeSeconds).toBe(20);

    const better = mergeLevelCompletion(first, {
      levelId: 3,
      moves: 5,
      stars: 3,
      timeSeconds: 11,
    });
    expect(getLevelProgress(better, 3)).toEqual({
      stars: 3,
      bestMoves: 5,
      bestTimeSeconds: 11,
    });
    expect(better.totalTimeSeconds).toBe(31);

    const worse = mergeLevelCompletion(better, {
      levelId: 3,
      moves: 12,
      stars: 1,
      timeSeconds: 40,
    });
    expect(getLevelProgress(worse, 3)).toEqual({
      stars: 3,
      bestMoves: 5,
      bestTimeSeconds: 11,
    });
    expect(worse.totalTimeSeconds).toBe(71);

    expect(
      mergeLevelCompletion(worse, {
        levelId: 0,
        moves: 5,
        stars: 3,
        timeSeconds: 1,
      }),
    ).toBe(worse);
  });

  it('finds the first unfinished level and summarizes completed levels/stars', () => {
    let progress = createEmptyProgress();
    progress = mergeLevelCompletion(progress, {
      levelId: 1,
      moves: 1,
      stars: 3,
      timeSeconds: 2,
    });
    progress = mergeLevelCompletion(progress, {
      levelId: 3,
      moves: 4,
      stars: 2,
      timeSeconds: 5,
    });

    expect(firstUnfinishedLevel(progress, 4)).toBe(2);
    expect(summarizeProgress(progress, 4)).toEqual({ completed: 2, stars: 5 });
    expect(getLevelProgress(progress, 2)).toBeUndefined();
    expect(firstUnfinishedLevel(progress, 1)).toBeNull();
  });
});

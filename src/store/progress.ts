import type { Stars } from '@/engine/scoring';

/**
 * Versioned progress data (T4.1) kept free of React Native so it can be tested in
 * Node. The AsyncStorage service is a thin wrapper around this model.
 */

export const PROGRESS_VERSION = 1 as const;

export interface LevelProgress {
  readonly stars: Stars;
  readonly bestMoves: number;
  readonly bestTimeSeconds: number;
}

export interface ProgressData {
  readonly version: typeof PROGRESS_VERSION;
  /** Keyed by the stable numeric level id as a string, e.g. "12". */
  readonly levels: Readonly<Record<string, LevelProgress>>;
  /** Sum of completed-run times; the UI may show this as play time. */
  readonly totalTimeSeconds: number;
}

export interface LevelCompletion {
  readonly levelId: number;
  readonly moves: number;
  readonly stars: Stars;
  readonly timeSeconds: number;
}

export interface ProgressSummary {
  readonly completed: number;
  readonly stars: number;
}

export function createEmptyProgress(): ProgressData {
  return { version: PROGRESS_VERSION, levels: {}, totalTimeSeconds: 0 };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isStars(value: unknown): value is Stars {
  return value === 1 || value === 2 || value === 3;
}

/** Parse/sanitize saved JSON. Corrupt, missing or unknown-version data falls back safely. */
export function parseProgress(raw: string | null): ProgressData {
  if (raw === null) return createEmptyProgress();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return createEmptyProgress();
  }
  if (!isRecord(parsed) || parsed.version !== PROGRESS_VERSION) {
    return createEmptyProgress();
  }

  const levels: Record<string, LevelProgress> = {};
  if (isRecord(parsed.levels)) {
    for (const [key, value] of Object.entries(parsed.levels)) {
      const id = Number(key);
      if (!Number.isInteger(id) || id < 1 || id > 100 || !isRecord(value)) continue;
      if (
        !isStars(value.stars) ||
        !isNonNegativeInteger(value.bestMoves) ||
        value.bestMoves < 1 ||
        !isNonNegativeInteger(value.bestTimeSeconds)
      ) {
        continue;
      }
      levels[String(id)] = {
        stars: value.stars,
        bestMoves: value.bestMoves,
        bestTimeSeconds: value.bestTimeSeconds,
      };
    }
  }

  return {
    version: PROGRESS_VERSION,
    levels,
    totalTimeSeconds: isNonNegativeInteger(parsed.totalTimeSeconds) ? parsed.totalTimeSeconds : 0,
  };
}

export function serializeProgress(progress: ProgressData): string {
  return JSON.stringify(progress);
}

export function getLevelProgress(
  progress: ProgressData,
  levelId: number,
): LevelProgress | undefined {
  return progress.levels[String(levelId)];
}

export function mergeLevelCompletion(
  progress: ProgressData,
  completion: LevelCompletion,
): ProgressData {
  if (
    !Number.isInteger(completion.levelId) ||
    completion.levelId < 1 ||
    completion.levelId > 100 ||
    !Number.isInteger(completion.moves) ||
    completion.moves < 1 ||
    !isNonNegativeInteger(completion.timeSeconds) ||
    !isStars(completion.stars)
  ) {
    return progress;
  }
  const previous = getLevelProgress(progress, completion.levelId);
  const next: LevelProgress =
    previous === undefined
      ? {
          stars: completion.stars,
          bestMoves: completion.moves,
          bestTimeSeconds: completion.timeSeconds,
        }
      : {
          stars: Math.max(previous.stars, completion.stars) as Stars,
          bestMoves: Math.min(previous.bestMoves, completion.moves),
          bestTimeSeconds: Math.min(previous.bestTimeSeconds, completion.timeSeconds),
        };

  return {
    version: PROGRESS_VERSION,
    levels: { ...progress.levels, [String(completion.levelId)]: next },
    totalTimeSeconds: progress.totalTimeSeconds + completion.timeSeconds,
  };
}

/** First id without a completion record, or null when every generated level is done. */
export function firstUnfinishedLevel(progress: ProgressData, levelCount: number): number | null {
  for (let id = 1; id <= levelCount; id += 1) {
    if (getLevelProgress(progress, id) === undefined) return id;
  }
  return null;
}

export function summarizeProgress(progress: ProgressData, levelCount: number): ProgressSummary {
  let completed = 0;
  let stars = 0;
  for (let id = 1; id <= levelCount; id += 1) {
    const level = getLevelProgress(progress, id);
    if (level === undefined) continue;
    completed += 1;
    stars += level.stars;
  }
  return { completed, stars };
}

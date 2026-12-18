import { RAW_LEVELS } from '@/levels/catalog.generated';
import { validateLevel, type LevelValidationResult } from '@/levels/levelSchema';

/**
 * App-facing ordered level catalog (T2.4).
 *
 * The 100 JSON levels are generated outside the app bundle path by `levels:build`.
 * They are structurally validated when this module is evaluated; a malformed entry
 * stays in its catalog slot as `{ ok: false, issues }` so a loader can show "level
 * unavailable" instead of crashing (review P1-19). Solver/semantic validation stays
 * in tooling and is never imported here.
 */

export interface LevelCatalogEntry {
  /** 1-based position in the ordered catalog; also the expected JSON level id. */
  readonly id: number;
  readonly result: LevelValidationResult;
}

function validateCatalogEntry(raw: unknown, expectedId: number): LevelValidationResult {
  const result = validateLevel(raw);
  if (!result.ok) return result;
  if (result.level.id !== expectedId) {
    return {
      ok: false,
      issues: [
        {
          path: 'id',
          message: `catalog position ${expectedId} contains level id ${result.level.id}`,
        },
      ],
    };
  }
  return result;
}

/** Ordered ids 1..LEVEL_COUNT; invalid entries remain present with their issues. */
export const LEVEL_CATALOG: readonly LevelCatalogEntry[] = RAW_LEVELS.map((raw, index) => {
  const id = index + 1;
  return { id, result: validateCatalogEntry(raw, id) };
});

export const LEVEL_COUNT = LEVEL_CATALOG.length;

/** Look up one level by its stable id; undefined means there is no such catalog slot. */
export function getLevel(id: number): LevelValidationResult | undefined {
  if (!Number.isInteger(id) || id < 1 || id > LEVEL_COUNT) return undefined;
  return LEVEL_CATALOG[id - 1]?.result;
}

import { MAX_LEVEL_ID, MIN_LEVEL_ID, type LevelDefinition } from '@/levels/levelSchema';

/**
 * Generated level artifact formats (T2.4).
 *
 * The manifest is the ordered list of level files plus their key metadata. The
 * generated TypeScript catalog imports those files for the app; it contains no
 * solver code. `levels:build` writes all three, and `levels:check` verifies them.
 */

export const LEVEL_ARTIFACT_SCHEMA_VERSION = 1;
export const LEVELS_DIRECTORY = 'assets/levels';
export const LEVEL_MANIFEST_FILE = 'manifest.json';
export const LEVEL_CATALOG_FILE = 'src/levels/catalog.generated.ts';

export interface LevelManifestEntry {
  readonly id: number;
  readonly file: string;
  readonly width: number;
  readonly height: number;
  readonly optimalMoves: number;
  readonly recommendedMoves: number;
}

export interface LevelManifest {
  readonly schemaVersion: number;
  readonly count: number;
  readonly levels: readonly LevelManifestEntry[];
}

export type LevelManifestResult =
  | { readonly ok: true; readonly manifest: LevelManifest }
  | { readonly ok: false; readonly errors: readonly string[] };

export function allLevelIds(): readonly number[] {
  return Array.from(
    { length: MAX_LEVEL_ID - MIN_LEVEL_ID + 1 },
    (_, index) => MIN_LEVEL_ID + index,
  );
}

export function levelFileName(id: number): string {
  if (!Number.isInteger(id) || id < MIN_LEVEL_ID || id > MAX_LEVEL_ID) {
    throw new RangeError(`level id must be an integer in ${MIN_LEVEL_ID}..${MAX_LEVEL_ID}`);
  }
  return `level-${String(id).padStart(3, '0')}.json`;
}

export function levelImportName(id: number): string {
  if (!Number.isInteger(id) || id < MIN_LEVEL_ID || id > MAX_LEVEL_ID) {
    throw new RangeError(`level id must be an integer in ${MIN_LEVEL_ID}..${MAX_LEVEL_ID}`);
  }
  return `level${String(id).padStart(3, '0')}`;
}

export function buildManifest(levels: readonly LevelDefinition[]): LevelManifest {
  const ordered = [...levels].sort((a, b) => a.id - b.id);
  const seen = new Set<number>();
  for (const level of ordered) {
    if (seen.has(level.id)) throw new Error(`duplicate level id ${level.id}`);
    seen.add(level.id);
  }
  return {
    schemaVersion: LEVEL_ARTIFACT_SCHEMA_VERSION,
    count: ordered.length,
    levels: ordered.map((level) => ({
      id: level.id,
      file: levelFileName(level.id),
      width: level.width,
      height: level.height,
      optimalMoves: level.optimalMoves,
      recommendedMoves: level.recommendedMoves,
    })),
  };
}

export function readManifest(input: unknown): LevelManifestResult {
  const errors: string[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['manifest must be a JSON object'] };
  }
  const value = input as Record<string, unknown>;
  if (value.schemaVersion !== LEVEL_ARTIFACT_SCHEMA_VERSION) {
    errors.push(`manifest.schemaVersion must be ${LEVEL_ARTIFACT_SCHEMA_VERSION}`);
  }
  if (typeof value.count !== 'number' || !Number.isInteger(value.count) || value.count < 1) {
    errors.push('manifest.count must be a positive integer');
  }
  if (!Array.isArray(value.levels)) {
    errors.push('manifest.levels must be an array');
    return { ok: false, errors };
  }
  if (typeof value.count === 'number' && value.count !== value.levels.length) {
    errors.push('manifest.count must equal manifest.levels.length');
  }

  const levels: LevelManifestEntry[] = [];
  value.levels.forEach((raw, index) => {
    const path = `manifest.levels[${index}]`;
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      errors.push(`${path} must be an object`);
      return;
    }
    const entry = raw as Record<string, unknown>;
    const expectedFile =
      typeof entry.id === 'number' && Number.isInteger(entry.id)
        ? entry.id >= MIN_LEVEL_ID && entry.id <= MAX_LEVEL_ID
          ? levelFileName(entry.id)
          : null
        : null;
    if (expectedFile === null) {
      errors.push(`${path}.id must be an integer in ${MIN_LEVEL_ID}..${MAX_LEVEL_ID}`);
    }
    if (typeof entry.file !== 'string' || entry.file !== expectedFile) {
      errors.push(`${path}.file must match its id filename`);
    }
    for (const field of ['width', 'height', 'optimalMoves', 'recommendedMoves'] as const) {
      const fieldValue = entry[field];
      if (typeof fieldValue !== 'number' || !Number.isInteger(fieldValue) || fieldValue < 1) {
        errors.push(`${path}.${field} must be a positive integer`);
      }
    }
    if (typeof entry.id === 'number' && typeof entry.file === 'string') {
      levels.push({
        id: entry.id,
        file: entry.file,
        width: typeof entry.width === 'number' ? entry.width : 0,
        height: typeof entry.height === 'number' ? entry.height : 0,
        optimalMoves: typeof entry.optimalMoves === 'number' ? entry.optimalMoves : 0,
        recommendedMoves: typeof entry.recommendedMoves === 'number' ? entry.recommendedMoves : 0,
      });
    }
  });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    manifest: {
      schemaVersion: LEVEL_ARTIFACT_SCHEMA_VERSION,
      count: value.count as number,
      levels,
    },
  };
}

export function levelArtifactJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** Raw TypeScript source before Prettier formatting. Deterministic and comment-headed. */
export function catalogSource(levels: readonly LevelDefinition[]): string {
  const ordered = [...levels].sort((a, b) => a.id - b.id);
  const lines = ['// This file is generated by `npm run levels:build`. Do not edit by hand.', ''];
  for (const level of ordered) {
    lines.push(
      `import ${levelImportName(level.id)} from '@assets/levels/${levelFileName(level.id)}';`,
    );
  }
  lines.push('', 'export const RAW_LEVELS: readonly unknown[] = [');
  for (const level of ordered) {
    lines.push(`  ${levelImportName(level.id)},`);
  }
  lines.push('];', '');
  return lines.join('\n');
}

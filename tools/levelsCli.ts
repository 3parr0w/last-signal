/// <reference types="node" />

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { format } from 'prettier';

import type { LevelDefinition } from '@/levels/levelSchema';
import {
  LEVEL_CATALOG_FILE,
  LEVEL_MANIFEST_FILE,
  LEVELS_DIRECTORY,
  allLevelIds,
  buildManifest,
  catalogSource,
  levelArtifactJson,
  levelFileName,
  readManifest,
  type LevelManifest,
} from '@tools/levelArtifacts';
import {
  GENERATOR_DEFAULT_MAX_NODES,
  generateLevels,
  levelGenerationSpec,
  recommendedMovesFor,
  type GeneratedLevel,
} from '@tools/levelGenerator';
import { validateLevelSemantics } from '@tools/levelValidator';
import type { SolveOptions } from '@tools/solver';

/**
 * `levels:build` and `levels:check` CLI (T2.4).
 *
 * Build is deterministic: it regenerates the 100 level JSON files, the manifest and
 * the app-facing generated catalog from the seeded T2.3 generator. Check never writes;
 * it re-parses every committed artifact, proves every level semantically with the
 * solver, compares the manifest/catalog and verifies each id's difficulty band.
 */

export const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));

export interface LevelArtifactPaths {
  readonly levelsDirectory: string;
  readonly manifestFile: string;
  readonly catalogFile: string;
}

export function artifactPaths(root: string = PROJECT_ROOT): LevelArtifactPaths {
  const levelsDirectory = join(root, LEVELS_DIRECTORY);
  return {
    levelsDirectory,
    manifestFile: join(levelsDirectory, LEVEL_MANIFEST_FILE),
    catalogFile: join(root, LEVEL_CATALOG_FILE),
  };
}

const JSON_FORMAT_OPTIONS = {
  parser: 'json' as const,
  printWidth: 100,
  tabWidth: 2,
  endOfLine: 'lf' as const,
};

const TS_FORMAT_OPTIONS = {
  parser: 'typescript' as const,
  singleQuote: true,
  semi: true,
  printWidth: 100,
  trailingComma: 'all' as const,
  arrowParens: 'always' as const,
  endOfLine: 'lf' as const,
};

async function formatJson(value: unknown): Promise<string> {
  return format(levelArtifactJson(value), JSON_FORMAT_OPTIONS);
}

async function formatTypeScript(source: string): Promise<string> {
  return format(source, TS_FORMAT_OPTIONS);
}

function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

export interface LevelArtifactsReport {
  readonly levelCount: number;
  readonly totalNodes: number;
  readonly totalAttempts: number;
  readonly minOptimalMoves: number;
  readonly maxOptimalMoves: number;
  readonly manifest: LevelManifest;
}

export interface BuildLevelReport extends LevelArtifactsReport {
  readonly generated: readonly GeneratedLevel[];
}

/** Write a supplied generated set (used by build and by isolated CLI tests). */
export async function writeLevelArtifacts(
  root: string,
  generated: readonly GeneratedLevel[],
): Promise<LevelArtifactsReport> {
  if (generated.length === 0) throw new Error('cannot write an empty level set');
  const levels = generated.map((entry) => entry.level);
  const manifest = buildManifest(levels);
  const paths = artifactPaths(root);
  await mkdir(paths.levelsDirectory, { recursive: true });
  await mkdir(dirname(paths.catalogFile), { recursive: true });

  await Promise.all(
    generated.map(async (entry) => {
      const json = await formatJson(entry.level);
      await writeFile(join(paths.levelsDirectory, levelFileName(entry.level.id)), json, 'utf8');
    }),
  );
  await writeFile(paths.manifestFile, await formatJson(manifest), 'utf8');
  await writeFile(paths.catalogFile, await formatTypeScript(catalogSource(levels)), 'utf8');

  const expectedFiles = new Set(levels.map((level) => levelFileName(level.id)));
  for (const name of await readdir(paths.levelsDirectory)) {
    if (/^level-\d{3}\.json$/.test(name) && !expectedFiles.has(name)) {
      await rm(join(paths.levelsDirectory, name));
    }
  }

  const optima = levels.map((level) => level.optimalMoves);
  return {
    levelCount: levels.length,
    totalNodes: generated.reduce((sum, entry) => sum + entry.nodes, 0),
    totalAttempts: generated.reduce((sum, entry) => sum + entry.attempts, 0),
    minOptimalMoves: Math.min(...optima),
    maxOptimalMoves: Math.max(...optima),
    manifest,
  };
}

/** Generate and write all 100 levels, the manifest and the generated catalog. */
export async function buildLevelArtifacts(root: string = PROJECT_ROOT): Promise<BuildLevelReport> {
  const generated = generateLevels();
  const report = await writeLevelArtifacts(root, generated);
  return { ...report, generated };
}

export interface CheckLevelsOptions {
  readonly expectedIds?: readonly number[];
  readonly solverOptions?: SolveOptions;
}

export interface CheckLevelsReport {
  readonly ok: boolean;
  readonly errors: readonly string[];
  readonly levelCount: number;
  readonly totalOptimalMoves: number;
  readonly totalNodes: number;
  readonly minOptimalMoves: number | null;
  readonly maxOptimalMoves: number | null;
}

function emptyReport(errors: readonly string[]): CheckLevelsReport {
  return {
    ok: false,
    errors,
    levelCount: 0,
    totalOptimalMoves: 0,
    totalNodes: 0,
    minOptimalMoves: null,
    maxOptimalMoves: null,
  };
}

function sameNumberList(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/**
 * Verify on-disk artifacts without modifying anything. Any structural/semantic issue,
 * stale catalog/manifest, extra level file, or optimum outside its generator band makes
 * the report fail. A solver budget stop is reported as `unverified`, never accepted.
 */
export async function checkLevelArtifacts(
  root: string = PROJECT_ROOT,
  options: CheckLevelsOptions = {},
): Promise<CheckLevelsReport> {
  const expectedIds = options.expectedIds ?? allLevelIds();
  const solverOptions = options.solverOptions ?? {
    maxNodes: GENERATOR_DEFAULT_MAX_NODES,
  };
  const paths = artifactPaths(root);
  const errors: string[] = [];

  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(await readFile(paths.manifestFile, 'utf8'));
  } catch (error) {
    return emptyReport([
      `cannot read ${LEVEL_MANIFEST_FILE}: ${error instanceof Error ? error.message : String(error)}`,
    ]);
  }
  const manifestResult = readManifest(rawManifest);
  if (!manifestResult.ok) return emptyReport(manifestResult.errors);
  const manifest = manifestResult.manifest;

  const actualIds = manifest.levels.map((entry) => entry.id);
  if (!sameNumberList(actualIds, expectedIds)) {
    errors.push(
      `manifest ids must be exactly ${expectedIds[0] ?? 'none'}..${expectedIds[expectedIds.length - 1] ?? 'none'} (found ${actualIds.join(', ')})`,
    );
  }

  const normalizedLevels: LevelDefinition[] = [];
  let totalOptimalMoves = 0;
  let totalNodes = 0;
  const validOptima: number[] = [];

  for (const entry of manifest.levels) {
    const prefix = `level ${entry.id}`;
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(join(paths.levelsDirectory, entry.file), 'utf8'));
    } catch (error) {
      errors.push(
        `${prefix}: cannot read ${entry.file}: ${error instanceof Error ? error.message : String(error)}`,
      );
      continue;
    }

    const validation = validateLevelSemantics(raw, solverOptions);
    if (validation.status === 'invalid') {
      for (const issue of validation.issues) {
        errors.push(`${prefix}: invalid ${issue.path || '<root>'}: ${issue.message}`);
      }
      continue;
    }
    if (validation.status === 'unverified') {
      errors.push(
        `${prefix}: unverified (${validation.stopReason}, ${validation.nodes} evaluations)`,
      );
      continue;
    }

    const level = validation.level;
    normalizedLevels.push(level);
    totalOptimalMoves += level.optimalMoves;
    totalNodes += validation.nodes;
    validOptima.push(level.optimalMoves);

    if (level.id !== entry.id) {
      errors.push(`${prefix}: JSON id is ${level.id}`);
    }
    if (entry.file !== levelFileName(level.id)) {
      errors.push(`${prefix}: manifest file ${entry.file} does not match id ${level.id}`);
    }
    for (const field of ['width', 'height', 'optimalMoves', 'recommendedMoves'] as const) {
      if (entry[field] !== level[field]) {
        errors.push(`${prefix}: manifest ${field}=${entry[field]} but file has ${level[field]}`);
      }
    }

    const spec = levelGenerationSpec(level.id);
    if (level.width !== spec.width || level.height !== spec.height) {
      errors.push(
        `${prefix}: board ${level.width}x${level.height} is outside generator band ${spec.width}x${spec.height}`,
      );
    }
    if (level.targets.length !== spec.targetCount) {
      errors.push(
        `${prefix}: ${level.targets.length} targets, generator band requires ${spec.targetCount}`,
      );
    }
    if (level.optimalMoves < spec.optimalMin || level.optimalMoves > spec.optimalMax) {
      errors.push(
        `${prefix}: optimum ${level.optimalMoves} outside band ${spec.optimalMin}..${spec.optimalMax}`,
      );
    }
    if (level.recommendedMoves !== recommendedMovesFor(level.optimalMoves)) {
      errors.push(
        `${prefix}: recommendedMoves ${level.recommendedMoves} is not ceil(optimalMoves * 1.35)`,
      );
    }
  }

  try {
    const expectedFileNames = new Set(expectedIds.map(levelFileName));
    for (const name of await readdir(paths.levelsDirectory)) {
      if (/^level-\d{3}\.json$/.test(name) && !expectedFileNames.has(name)) {
        errors.push(`unexpected level artifact: ${LEVELS_DIRECTORY}/${name}`);
      }
    }
  } catch (error) {
    errors.push(
      `cannot list ${LEVELS_DIRECTORY}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (normalizedLevels.length === expectedIds.length) {
    try {
      const expectedCatalog = normalizeLineEndings(
        await formatTypeScript(catalogSource(normalizedLevels)),
      );
      const actualCatalog = normalizeLineEndings(await readFile(paths.catalogFile, 'utf8'));
      if (actualCatalog !== expectedCatalog) {
        errors.push(`${LEVEL_CATALOG_FILE} is stale; run npm run levels:build`);
      }
    } catch (error) {
      errors.push(
        `cannot verify ${LEVEL_CATALOG_FILE}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    levelCount: normalizedLevels.length,
    totalOptimalMoves,
    totalNodes,
    minOptimalMoves: validOptima.length > 0 ? Math.min(...validOptima) : null,
    maxOptimalMoves: validOptima.length > 0 ? Math.max(...validOptima) : null,
  };
}

/** CLI entry point. Returns a process exit code instead of calling process.exit(). */
export async function runCli(args: readonly string[] = process.argv.slice(2)): Promise<number> {
  const command = args[0];
  if (command === 'build') {
    const report = await buildLevelArtifacts();
    console.log(
      `levels:build wrote ${report.levelCount} levels; optimum ${report.minOptimalMoves}..${report.maxOptimalMoves}; ` +
        `${report.totalNodes} solver evaluations in ${report.totalAttempts} candidates`,
    );
    return 0;
  }
  if (command === 'check') {
    const report = await checkLevelArtifacts();
    if (report.ok) {
      console.log(
        `levels:check passed: ${report.levelCount} levels; optimum ${report.minOptimalMoves}..${report.maxOptimalMoves}; ` +
          `${report.totalOptimalMoves} total optimal taps; ${report.totalNodes} solver evaluations`,
      );
      return 0;
    }
    for (const error of report.errors) console.error(`levels:check: ${error}`);
    console.error(`levels:check failed with ${report.errors.length} error(s)`);
    return 1;
  }
  console.error('Usage: tsx tools/levelsCli.ts <build|check>');
  return 2;
}

const entryPath = process.argv[1];
const isMain =
  entryPath !== undefined && import.meta.url === pathToFileURL(resolve(entryPath)).href;
if (isMain) {
  runCli()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? (error.stack ?? error.message) : String(error));
      process.exitCode = 1;
    });
}

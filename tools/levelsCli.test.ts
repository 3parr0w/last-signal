import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { generateLevel } from '@tools/levelGenerator';
import {
  PROJECT_ROOT,
  artifactPaths,
  checkLevelArtifacts,
  writeLevelArtifacts,
} from '@tools/levelsCli';

const temporaryRoots: string[] = [];

async function fixtureRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'last-signal-levels-'));
  temporaryRoots.push(root);
  await writeLevelArtifacts(root, [generateLevel(1)]);
  return root;
}

afterEach(async () => {
  for (const root of temporaryRoots.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

describe('levels CLI artifact checks', () => {
  it('passes the full semantic check for the committed 100-level artifact set', async () => {
    const report = await checkLevelArtifacts(PROJECT_ROOT);
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.levelCount).toBe(100);
    expect(report.minOptimalMoves).toBe(1);
    expect(report.maxOptimalMoves).toBe(13);
  }, 60_000);

  it('writes a manifest/catalog fixture and check proves it with the solver', async () => {
    const root = await fixtureRoot();
    const report = await checkLevelArtifacts(root, { expectedIds: [1] });
    expect(report.errors).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.levelCount).toBe(1);
    expect(report.totalOptimalMoves).toBe(1);
    expect(report.totalNodes).toBeGreaterThan(0);
    expect(report.minOptimalMoves).toBe(1);
    expect(report.maxOptimalMoves).toBe(1);
  });

  it('detects a stale generated catalog', async () => {
    const root = await fixtureRoot();
    const paths = artifactPaths(root);
    await writeFile(paths.catalogFile, `${await readFile(paths.catalogFile, 'utf8')}\n// stale\n`);
    const report = await checkLevelArtifacts(root, { expectedIds: [1] });
    expect(report.ok).toBe(false);
    expect(report.errors.join('\n')).toMatch(/catalog\.generated\.ts is stale/);
  });

  it('rejects semantic move-count errors and reports solver budget stops separately', async () => {
    const root = await fixtureRoot();
    const paths = artifactPaths(root);
    const levelFile = join(paths.levelsDirectory, 'level-001.json');
    const level = JSON.parse(await readFile(levelFile, 'utf8')) as Record<string, unknown>;
    level.optimalMoves = 2;
    level.recommendedMoves = 3;
    await writeFile(levelFile, JSON.stringify(level));

    const wrongMoves = await checkLevelArtifacts(root, { expectedIds: [1] });
    expect(wrongMoves.ok).toBe(false);
    expect(wrongMoves.errors.join('\n')).toMatch(/invalid optimalMoves/);

    await writeLevelArtifacts(root, [generateLevel(1)]);
    const unverified = await checkLevelArtifacts(root, {
      expectedIds: [1],
      solverOptions: { maxNodes: 1 },
    });
    expect(unverified.ok).toBe(false);
    expect(unverified.errors.join('\n')).toMatch(/unverified \(node-limit/);
  });
});

import { describe, expect, it } from 'vitest';

import type { LevelDefinition } from '@/levels/levelSchema';
import {
  LEVEL_ARTIFACT_SCHEMA_VERSION,
  allLevelIds,
  buildManifest,
  catalogSource,
  levelFileName,
  levelImportName,
  readManifest,
} from '@tools/levelArtifacts';

function fixture(id: number): LevelDefinition {
  return {
    id,
    width: 3,
    height: 3,
    source: { x: 0, y: 1, direction: 'E' },
    targets: [{ x: 2, y: 1, direction: 'W' }],
    tiles: [{ x: 1, y: 1, type: 'straight', rotation: 0, locked: false }],
    optimalMoves: 1,
    recommendedMoves: 2,
  };
}

describe('level artifact helpers', () => {
  it('names and orders the 100 level files deterministically', () => {
    expect(allLevelIds()).toEqual(Array.from({ length: 100 }, (_, index) => index + 1));
    expect(levelFileName(1)).toBe('level-001.json');
    expect(levelFileName(42)).toBe('level-042.json');
    expect(levelFileName(100)).toBe('level-100.json');
    expect(levelImportName(1)).toBe('level001');
    expect(levelImportName(100)).toBe('level100');
    expect(() => levelFileName(0)).toThrow(RangeError);
    expect(() => levelFileName(101)).toThrow(RangeError);
  });

  it('builds a sorted manifest with matching metadata', () => {
    const first = fixture(1);
    const second = fixture(2);
    const manifest = buildManifest([second, first]);
    expect(manifest).toEqual({
      schemaVersion: LEVEL_ARTIFACT_SCHEMA_VERSION,
      count: 2,
      levels: [
        {
          id: 1,
          file: 'level-001.json',
          width: 3,
          height: 3,
          optimalMoves: 1,
          recommendedMoves: 2,
        },
        {
          id: 2,
          file: 'level-002.json',
          width: 3,
          height: 3,
          optimalMoves: 1,
          recommendedMoves: 2,
        },
      ],
    });
    expect(readManifest(manifest)).toEqual({ ok: true, manifest });
    expect(() => buildManifest([first, first])).toThrow(/duplicate/);
  });

  it('rejects malformed manifest shapes, versions and file names', () => {
    const manifest = buildManifest([fixture(1)]);
    expect(readManifest(null).ok).toBe(false);
    expect(readManifest({ ...manifest, schemaVersion: 99 }).ok).toBe(false);
    expect(readManifest({ ...manifest, count: 2 }).ok).toBe(false);
    expect(readManifest({ ...manifest, levels: null }).ok).toBe(false);
    expect(
      readManifest({
        ...manifest,
        levels: [{ ...manifest.levels[0], file: '../escape.json' }],
      }).ok,
    ).toBe(false);
  });

  it('emits sorted app imports and raw levels without solver code', () => {
    const source = catalogSource([fixture(2), fixture(1)]);
    expect(source).toContain("import level001 from '@assets/levels/level-001.json';");
    expect(source.indexOf('level001')).toBeLessThan(source.indexOf('level002'));
    expect(source).toContain('export const RAW_LEVELS: readonly unknown[] = [');
    expect(source).toContain('  level002,');
    expect(source).not.toMatch(/solver|levelValidator/i);
  });
});

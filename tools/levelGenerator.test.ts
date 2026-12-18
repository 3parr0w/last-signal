import { describe, expect, it } from 'vitest';

import { rotateTile } from '@/engine/rotation';
import { computeSignal } from '@/engine/signal';
import { levelToBoard } from '@/levels/levelSchema';
import {
  LEVEL_GENERATION_BANDS,
  generateLevel,
  generateLevels,
  levelGenerationSpec,
  recommendedMovesFor,
} from '@tools/levelGenerator';
import { validateLevelSemantics } from '@tools/levelValidator';

describe('level generation bands', () => {
  it('cover ids 1..100 exactly once with valid progression parameters', () => {
    const ids = LEVEL_GENERATION_BANDS.flatMap((band) =>
      Array.from({ length: band.lastId - band.firstId + 1 }, (_, index) => band.firstId + index),
    );
    expect(ids).toEqual(Array.from({ length: 100 }, (_, index) => index + 1));

    for (const band of LEVEL_GENERATION_BANDS) {
      expect(band.width).toBeGreaterThanOrEqual(2);
      expect(band.height).toBeGreaterThanOrEqual(2);
      expect(band.optimalMin).toBeGreaterThanOrEqual(1);
      expect(band.optimalMax).toBeGreaterThanOrEqual(band.optimalMin);
      expect(band.targetCount).toBeGreaterThanOrEqual(1);
      expect(band.mainPathMin).toBeGreaterThanOrEqual(4);
      expect(band.mainPathMax).toBeGreaterThanOrEqual(band.mainPathMin);
      expect(band.branchMin).toBeGreaterThanOrEqual(1);
      expect(band.branchMax).toBeGreaterThanOrEqual(band.branchMin);
      expect(band.distractorRate).toBeGreaterThanOrEqual(0);
      expect(band.distractorRate).toBeLessThanOrEqual(1);
      expect(band.lockedDistractorRate).toBeGreaterThanOrEqual(0);
      expect(band.lockedDistractorRate).toBeLessThanOrEqual(1);
    }
  });

  it('derives deterministic specs and rejects ids outside 1..100', () => {
    expect(levelGenerationSpec(1)).toEqual(levelGenerationSpec(1));
    expect(levelGenerationSpec(100).id).toBe(100);
    expect(levelGenerationSpec(1).seed).not.toBe(levelGenerationSpec(2).seed);
    expect(() => levelGenerationSpec(0)).toThrow(RangeError);
    expect(() => levelGenerationSpec(101)).toThrow(RangeError);
    expect(() => levelGenerationSpec(1.5)).toThrow(RangeError);
  });
});

describe('two-star recommendation margin', () => {
  it('uses ceil(optimalMoves * 1.35)', () => {
    expect(recommendedMovesFor(1)).toBe(2);
    expect(recommendedMovesFor(2)).toBe(3);
    expect(recommendedMovesFor(3)).toBe(5);
    expect(recommendedMovesFor(10)).toBe(14);
    expect(recommendedMovesFor(13)).toBe(18);
  });

  it('rejects non-positive and non-integer optimum values', () => {
    expect(() => recommendedMovesFor(0)).toThrow(RangeError);
    expect(() => recommendedMovesFor(1.5)).toThrow(RangeError);
  });
});

describe('generateLevel', () => {
  it('is deterministic and returns a solved-tree level whose optimum is in its band', () => {
    const first = generateLevel(1);
    const second = generateLevel(1);
    expect(second.level).toEqual(first.level);
    expect(second.taps).toEqual(first.taps);
    expect(second.nodes).toBe(first.nodes);
    expect(second.attempts).toBe(first.attempts);

    expect(first.level.id).toBe(1);
    expect(first.optimalMoves).toBeGreaterThanOrEqual(first.optimalMin);
    expect(first.optimalMoves).toBeLessThanOrEqual(first.optimalMax);
    expect(first.recommendedMoves).toBe(recommendedMovesFor(first.optimalMoves));
    expect(first.level.optimalMoves).toBe(first.optimalMoves);
    expect(first.level.recommendedMoves).toBe(first.recommendedMoves);
    expect(first.taps).toHaveLength(first.optimalMoves);
  });

  it('produces replayable solutions across bands, including multi-target levels', () => {
    for (const id of [1, 25, 55, 65, 81]) {
      const generated = generateLevel(id);
      const spec = levelGenerationSpec(id);
      const level = generated.level;

      expect(level.id, `id ${id}`).toBe(id);
      expect(level.targets, `id ${id}`).toHaveLength(spec.targetCount);
      expect(generated.optimalMoves, `id ${id}`).toBeGreaterThanOrEqual(spec.optimalMin);
      expect(generated.optimalMoves, `id ${id}`).toBeLessThanOrEqual(spec.optimalMax);
      expect(generated.recommendedMoves, `id ${id}`).toBe(
        recommendedMovesFor(generated.optimalMoves),
      );
      expect(generated.taps, `id ${id}`).toHaveLength(generated.optimalMoves);

      let board = levelToBoard(level);
      expect(computeSignal(board).allTargetsPowered, `id ${id}`).toBe(false);
      for (const tap of generated.taps) board = rotateTile(board, tap.x, tap.y);
      expect(computeSignal(board).allTargetsPowered, `id ${id}`).toBe(true);

      const validated = validateLevelSemantics(level, { maxNodes: generated.nodes });
      expect(validated.status, `id ${id}`).toBe('valid');
      if (validated.status === 'valid') {
        expect(validated.optimalMoves, `id ${id}`).toBe(generated.optimalMoves);
        expect(validated.taps, `id ${id}`).toEqual(generated.taps);
      }
    }
  });

  it('generates distinct levels for different ids and rejects invalid requests', () => {
    expect(generateLevel(1).level).not.toEqual(generateLevel(2).level);
    expect(generateLevels).toBeTypeOf('function');
    expect(() => generateLevel(1, { maxAttempts: 0 })).toThrow(RangeError);
    expect(() => generateLevel(101)).toThrow(RangeError);
  });
});

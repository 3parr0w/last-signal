import { describe, expect, it } from 'vitest';

import { rotateTile } from '@/engine/rotation';
import { computeSignal } from '@/engine/signal';
import {
  levelToBoard,
  validateLevel,
  type LevelDefinition,
  type LevelIssue,
} from '@/levels/levelSchema';
import { validateLevelSemantics, type LevelSemanticValidationResult } from '@tools/levelValidator';

interface RawLevel {
  id?: unknown;
  width?: unknown;
  height?: unknown;
  optimalMoves?: unknown;
  recommendedMoves?: unknown;
  source?: unknown;
  targets?: unknown;
  tiles?: unknown;
}

/** A structurally valid 3x3 level, unsolved at load: one tap turns the straight tile EW. */
function rawLevel(): RawLevel {
  return {
    id: 1,
    width: 3,
    height: 3,
    source: { x: 0, y: 1, direction: 'E' },
    targets: [{ x: 2, y: 1, direction: 'W' }],
    tiles: [{ x: 1, y: 1, type: 'straight' }],
    optimalMoves: 1,
    recommendedMoves: 2,
  };
}

/** A structurally valid 4x3 level whose two straight tiles each need one tap: optimum 2. */
function twoTapLevel(): RawLevel {
  return {
    id: 2,
    width: 4,
    height: 3,
    source: { x: 0, y: 1, direction: 'E' },
    targets: [{ x: 3, y: 1, direction: 'W' }],
    tiles: [
      { x: 1, y: 1, type: 'straight' },
      { x: 2, y: 1, type: 'straight' },
    ],
    optimalMoves: 2,
    recommendedMoves: 2,
  };
}

function expectValid(
  result: LevelSemanticValidationResult,
): Extract<LevelSemanticValidationResult, { status: 'valid' }> {
  expect(result.status).toBe('valid');
  if (result.status !== 'valid') {
    throw new Error(`expected valid, got ${JSON.stringify(result)}`);
  }
  return result;
}

function invalidIssues(result: LevelSemanticValidationResult): readonly LevelIssue[] {
  expect(result.status).toBe('invalid');
  if (result.status !== 'invalid') {
    throw new Error(`expected invalid, got ${JSON.stringify(result)}`);
  }
  return result.issues;
}

function expectStructuralValid(input: unknown): LevelDefinition {
  const result = validateLevel(input);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.level;
}

function applyTaps(
  level: LevelDefinition,
  taps: readonly { readonly x: number; readonly y: number }[],
) {
  let board = levelToBoard(level);
  for (const tap of taps) board = rotateTile(board, tap.x, tap.y);
  return board;
}

describe('validateLevelSemantics — valid levels', () => {
  it('normalizes through validateLevel and returns the proven optimum and replayable taps', () => {
    const raw = rawLevel();
    const result = validateLevelSemantics(raw);
    const valid = expectValid(result);

    expect(valid.level).toEqual({
      id: 1,
      width: 3,
      height: 3,
      source: { x: 0, y: 1, direction: 'E' },
      targets: [{ x: 2, y: 1, direction: 'W' }],
      tiles: [{ x: 1, y: 1, type: 'straight', rotation: 0, locked: false }],
      optimalMoves: 1,
      recommendedMoves: 2,
    });
    expect(valid.optimalMoves).toBe(1);
    expect(valid.taps).toEqual([{ x: 1, y: 1 }]);
    expect(valid.nodes).toBeGreaterThan(0);
    expect(computeSignal(levelToBoard(valid.level)).allTargetsPowered).toBe(false);
    expect(computeSignal(applyTaps(valid.level, valid.taps)).allTargetsPowered).toBe(true);
  });

  it('accepts a two-tap optimum when both move counts are correct', () => {
    const valid = expectValid(validateLevelSemantics(twoTapLevel()));
    expect(valid.optimalMoves).toBe(2);
    expect(valid.taps).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
    expect(computeSignal(applyTaps(valid.level, valid.taps)).allTargetsPowered).toBe(true);
  });

  it('requires every target to be powered, including multi-target levels', () => {
    const raw: RawLevel = {
      id: 3,
      width: 3,
      height: 3,
      source: { x: 0, y: 1, direction: 'E' },
      targets: [
        { x: 1, y: 0, direction: 'S' },
        { x: 2, y: 1, direction: 'W' },
      ],
      tiles: [{ x: 1, y: 1, type: 'tee', rotation: 1 }],
      optimalMoves: 3,
      recommendedMoves: 4,
    };
    const valid = expectValid(validateLevelSemantics(raw));
    expect(valid.optimalMoves).toBe(3);
    expect(valid.taps).toHaveLength(3);
    expect(valid.taps.every((tap) => tap.x === 1 && tap.y === 1)).toBe(true);
    expect(computeSignal(applyTaps(valid.level, valid.taps)).allTargetsPowered).toBe(true);
  });
});

describe('validateLevelSemantics — semantic rejections', () => {
  it('rejects an initial state that is already solved', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'straight', rotation: 1 }];
    expectStructuralValid(raw);

    const result = validateLevelSemantics(raw);
    const issues = invalidIssues(result);
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toBe('');
    expect(issues[0]?.message).toMatch(/initial state is already solved/i);

    // The initial-state rejection happens before the solver, even with a tiny budget.
    expect(validateLevelSemantics(raw, { maxNodes: 1 }).status).toBe('invalid');
  });

  it('rejects a structurally valid level that is unsolvable', () => {
    const raw: RawLevel = {
      id: 4,
      width: 3,
      height: 3,
      source: { x: 0, y: 0, direction: 'E' }, // points into an empty cell
      targets: [{ x: 2, y: 1, direction: 'W' }],
      tiles: [{ x: 1, y: 1, type: 'straight' }],
      optimalMoves: 1,
      recommendedMoves: 2,
    };
    expectStructuralValid(raw);

    const issues = invalidIssues(validateLevelSemantics(raw));
    expect(issues).toHaveLength(1);
    expect(issues[0]?.path).toBe('');
    expect(issues[0]?.message).toMatch(/level is unsolvable/i);
  });

  it('rejects a declared optimum above the solver optimum', () => {
    const raw = rawLevel();
    raw.optimalMoves = 3;
    raw.recommendedMoves = 4; // still passes structural recommendedMoves >= optimalMoves
    expectStructuralValid(raw);

    const issues = invalidIssues(validateLevelSemantics(raw));
    expect(issues.map((issue) => issue.path)).toEqual(['optimalMoves']);
    expect(issues[0]?.message).toContain('solver optimum is 1');
    expect(issues[0]?.message).toContain('declares 3');
  });

  it('rejects a declared optimum and recommendedMoves below the true optimum', () => {
    const raw = twoTapLevel();
    raw.optimalMoves = 1;
    raw.recommendedMoves = 1; // structurally valid against the declared optimalMoves
    expectStructuralValid(raw);

    const issues = invalidIssues(validateLevelSemantics(raw));
    expect(issues.map((issue) => issue.path)).toEqual(['optimalMoves', 'recommendedMoves']);
    expect(issues[0]?.message).toContain('solver optimum is 2');
    expect(issues[1]?.message).toContain('solver optimum (2)');
  });
});

describe('validateLevelSemantics — structure and solver budgets', () => {
  it('returns structural issues without running semantic checks', () => {
    const raw = rawLevel();
    raw.targets = [];
    const issues = invalidIssues(validateLevelSemantics(raw));
    const structural = validateLevel(raw);
    expect(structural.ok).toBe(false);
    if (structural.ok) return;
    expect(issues).toEqual(structural.issues);
    expect(issues.map((issue) => issue.path)).toContain('targets');
  });

  it('never throws on non-object input', () => {
    const issues = invalidIssues(validateLevelSemantics(null));
    expect(issues.map((issue) => issue.path)).toContain('');
  });

  it('reports a node-budget stop as unverified rather than invalid', () => {
    const result = validateLevelSemantics(rawLevel(), { maxNodes: 1 });
    expect(result.status).toBe('unverified');
    if (result.status !== 'unverified') return;
    expect(result.stopReason).toBe('node-limit');
    expect(result.nodes).toBe(1);
    expect('issues' in result).toBe(false);
  });

  it('forwards the clock-backed wall-time budget and reports a separate stop reason', () => {
    let tick = 0;
    const result = validateLevelSemantics(rawLevel(), {
      timeLimitMs: 1,
      now: () => {
        tick += 1;
        return tick;
      },
    });
    expect(result.status).toBe('unverified');
    if (result.status !== 'unverified') return;
    expect(result.stopReason).toBe('time-limit');
    expect(result.nodes).toBe(0);
  });

  it('forwards invalid solver options instead of accepting a level', () => {
    expect(() => validateLevelSemantics(rawLevel(), { timeLimitMs: 1 })).toThrow(TypeError);
    expect(() => validateLevelSemantics(rawLevel(), { maxNodes: 0 })).toThrow(RangeError);
  });
});

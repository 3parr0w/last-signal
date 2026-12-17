import { describe, expect, it } from 'vitest';

import { boardFrom } from '@/engine/__tests__/helpers';
import { computeSignal } from '@/engine/signal';
import { DISTINCT_ROTATIONS, isRotatable, rotateTile } from '@/engine/index';
import { DIRECTIONS, type Board, type Direction, type Rotation, type Tile } from '@/engine/types';
import { validateLevel, type LevelDefinition } from '@/levels/levelSchema';

import {
  clockwiseTaps,
  solveBoard,
  solveLevel,
  type SolveResult,
  type SolverTap,
} from '@tools/solver';

function expectOptimal(result: SolveResult, moves: number): readonly SolverTap[] {
  expect(result.status).toBe('optimal');
  if (result.status !== 'optimal') throw new Error(`expected optimal, got ${result.status}`);
  expect(result.optimalMoves).toBe(moves);
  expect(result.taps).toHaveLength(moves);
  return result.taps;
}

function applyTaps(board: Board, taps: readonly SolverTap[]): Board {
  let current = board;
  for (const tap of taps) current = rotateTile(current, tap.x, tap.y);
  return current;
}

function validLevel(input: unknown): LevelDefinition {
  const result = validateLevel(input);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.level;
}

function lineLevel(tile: {
  readonly rotation?: Rotation;
  readonly locked?: boolean;
}): LevelDefinition {
  return validLevel({
    id: 1,
    width: 3,
    height: 3,
    source: { x: 0, y: 1, direction: 'E' },
    targets: [{ x: 2, y: 1, direction: 'W' }],
    tiles: [{ x: 1, y: 1, type: 'straight', ...tile }],
    optimalMoves: 1,
    recommendedMoves: 2,
  });
}

function statesOf(board: Board): { cell: number; states: number[]; costs: number[] }[] {
  const variables: { cell: number; states: number[]; costs: number[] }[] = [];
  board.cells.forEach((tile, cell) => {
    if (!isRotatable(tile)) return;
    const count = DISTINCT_ROTATIONS[tile.type];
    const initial = tile.rotation % count;
    variables.push({
      cell,
      states: Array.from({ length: count }, (_, state) => state),
      costs: Array.from({ length: count }, (_, state) => clockwiseTaps(initial, state, count)),
    });
  });
  return variables;
}

/** Independent exhaustive oracle for small boards; it shares no search code with the solver. */
function bruteForceOptimum(board: Board): number | null {
  const variables = statesOf(board);
  let best: number | null = null;
  const chosen: number[] = [];

  const visit = (index: number, cost: number): void => {
    if (best !== null && cost >= best) return;
    if (index === variables.length) {
      const cells: Tile[] = board.cells.slice();
      for (let i = 0; i < variables.length; i += 1) {
        const variable = variables[i];
        const cell = variables[i]?.cell;
        if (variable === undefined || cell === undefined) continue;
        const tile = cells[cell];
        if (tile === undefined) continue;
        cells[cell] = { ...tile, rotation: chosen[i] as Rotation };
      }
      const candidate: Board = { ...board, cells };
      if (computeSignal(candidate).allTargetsPowered) best = cost;
      return;
    }

    const variable = variables[index];
    if (variable === undefined) return;
    for (let i = 0; i < variable.states.length; i += 1) {
      chosen[index] = variable.states[i] as number;
      visit(index + 1, cost + (variable.costs[i] ?? 0));
    }
  };

  visit(0, 0);
  return best;
}

function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function validDirections(width: number, height: number, x: number, y: number): Direction[] {
  return DIRECTIONS.filter((direction) => {
    const dx = direction === 'E' ? 1 : direction === 'W' ? -1 : 0;
    const dy = direction === 'S' ? 1 : direction === 'N' ? -1 : 0;
    return x + dx >= 0 && y + dy >= 0 && x + dx < width && y + dy < height;
  });
}

function randomSmallBoard(seed: number): Board {
  const random = makeRandom(seed);
  const width = 3;
  const height = 3;
  const positions = Array.from({ length: width * height }, (_, index) => index);
  for (let i = positions.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [positions[i], positions[j]] = [positions[j] as number, positions[i] as number];
  }

  const placements: Record<string, { type: Tile['type']; rotation?: Rotation; locked?: boolean }> =
    {};
  const placeTerminal = (index: number, type: 'source' | 'target'): void => {
    const x = index % width;
    const y = Math.floor(index / width);
    const directions = validDirections(width, height, x, y);
    const direction = directions[Math.floor(random() * directions.length)] as Direction;
    const rotation = DIRECTIONS.indexOf(direction) as Rotation;
    placements[`${x},${y}`] = { type, rotation };
  };

  placeTerminal(positions[0] as number, 'source');
  const targetCount = random() < 0.4 ? 2 : 1;
  for (let i = 0; i < targetCount; i += 1) placeTerminal(positions[i + 1] as number, 'target');

  const rotatableTypes: Tile['type'][] = ['straight', 'corner', 'tee'];
  for (let i = targetCount + 1; i < positions.length; i += 1) {
    if (random() > 0.72) continue;
    const index = positions[i] as number;
    const x = index % width;
    const y = Math.floor(index / width);
    const roll = random();
    if (roll < 0.1) {
      placements[`${x},${y}`] = { type: 'cross' };
      continue;
    }
    const type = rotatableTypes[Math.floor(random() * rotatableTypes.length)] as Tile['type'];
    placements[`${x},${y}`] = {
      type,
      rotation: Math.floor(random() * 4) as Rotation,
      locked: random() < 0.12,
    };
  }
  return boardFrom(width, height, placements);
}

describe('clockwiseTaps', () => {
  it('wraps forwards across zero instead of returning a negative modulo', () => {
    expect(clockwiseTaps(3, 0, 4)).toBe(1);
    expect(clockwiseTaps(2, 0, 4)).toBe(2);
    expect(clockwiseTaps(0, 3, 4)).toBe(3);
    expect(clockwiseTaps(1, 0, 2)).toBe(1);
  });

  it('returns zero for the same state and validates the state count', () => {
    expect(clockwiseTaps(0, 0, 4)).toBe(0);
    expect(clockwiseTaps(3, 3, 4)).toBe(0);
    expect(() => clockwiseTaps(0, 0, 0)).toThrow(RangeError);
    expect(() => clockwiseTaps(0, 0, 2.5)).toThrow(RangeError);
  });
});

describe('solveLevel and solveBoard', () => {
  it('solves the documented three-cell straight-tile level in one tap', () => {
    const level = lineLevel({});
    const result = solveLevel(level);
    const taps = expectOptimal(result, 1);

    expect(taps).toEqual([{ x: 1, y: 1 }]);
    expect(result.nodes).toBeGreaterThan(0);

    const solved = applyTaps(
      boardFrom(3, 3, {
        '0,1': { type: 'source', rotation: 1 },
        '1,1': { type: 'straight', rotation: 0 },
        '2,1': { type: 'target', rotation: 3 },
      }),
      taps,
    );
    expect(computeSignal(solved).allTargetsPowered).toBe(true);
  });

  it('returns an empty zero-tap solution when the initial board is already solved', () => {
    const board = boardFrom(3, 3, {
      '0,1': { type: 'source', rotation: 1 },
      '1,1': { type: 'straight', rotation: 1 },
      '2,1': { type: 'target', rotation: 3 },
    });
    const result = solveBoard(board);
    const taps = expectOptimal(result, 0);
    expect(taps).toEqual([]);
    expect(result.nodes).toBe(0);
  });

  it('counts clockwise taps across the 3 -> 0 boundary: a corner may cost three', () => {
    const board = boardFrom(2, 2, {
      '0,1': { type: 'source', rotation: 1 },
      '1,1': { type: 'corner', rotation: 0 },
      '1,0': { type: 'target', rotation: 2 },
    });
    const taps = expectOptimal(solveBoard(board), 3);
    expect(taps).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ]);
    expect(computeSignal(applyTaps(board, taps)).allTargetsPowered).toBe(true);
  });

  it('turns a tee through three taps to reach two targets at once', () => {
    const board = boardFrom(3, 3, {
      '0,1': { type: 'source', rotation: 1 },
      '1,1': { type: 'tee', rotation: 1 },
      '1,0': { type: 'target', rotation: 2 },
      '2,1': { type: 'target', rotation: 3 },
    });
    const taps = expectOptimal(solveBoard(board), 3);
    expect(taps.every((tap) => tap.x === 1 && tap.y === 1)).toBe(true);
    expect(computeSignal(applyTaps(board, taps)).allTargetsPowered).toBe(true);
  });

  it('treats straight tiles as two distinct states and never pays for a visible half-turn', () => {
    const board = boardFrom(3, 3, {
      '1,0': { type: 'source', rotation: 2 },
      '1,1': { type: 'straight', rotation: 3 },
      '1,2': { type: 'target', rotation: 0 },
    });
    // Rotation 3 is the same EW connection as rotation 1; one tap reaches rotation 0 (NS).
    const taps = expectOptimal(solveBoard(board), 1);
    expect(computeSignal(applyTaps(board, taps)).allTargetsPowered).toBe(true);
  });

  it('cannot rotate a locked tile and reports an unsolvable board', () => {
    const result = solveBoard(
      boardFrom(3, 3, {
        '0,1': { type: 'source', rotation: 1 },
        '1,1': { type: 'straight', rotation: 0, locked: true },
        '2,1': { type: 'target', rotation: 3 },
      }),
    );
    expect(result.status).toBe('unsolvable');
  });

  it('reports a board with no targets as unsolvable, as the engine does', () => {
    const board = boardFrom(2, 2, { '0,0': { type: 'source', rotation: 1 } });
    expect(solveBoard(board).status).toBe('unsolvable');
  });

  it('uses the level board while ignoring its declared move counts', () => {
    const level = validLevel({
      id: 2,
      width: 3,
      height: 3,
      source: { x: 0, y: 1, direction: 'E' },
      targets: [{ x: 2, y: 1, direction: 'W' }],
      tiles: [{ x: 1, y: 1, type: 'straight', rotation: 0 }],
      optimalMoves: 99,
      recommendedMoves: 100,
    });
    expectOptimal(solveLevel(level), 1);
  });

  it('returns inconclusive rather than claiming a non-optimal result at the node budget', () => {
    const result = solveLevel(lineLevel({}), { maxNodes: 1 });
    expect(result.status).toBe('inconclusive');
    if (result.status !== 'inconclusive') return;
    expect(result.stopReason).toBe('node-limit');
    expect(result.nodes).toBe(1);
  });

  it('supports an injected time budget and reports time-limit separately', () => {
    let tick = 0;
    const result = solveLevel(lineLevel({}), {
      timeLimitMs: 1,
      now: () => {
        tick += 1;
        return tick;
      },
    });
    expect(result.status).toBe('inconclusive');
    if (result.status !== 'inconclusive') return;
    expect(result.stopReason).toBe('time-limit');
    expect(result.nodes).toBe(0);
  });

  it('requires an injected clock and validated budgets', () => {
    expect(() => solveLevel(lineLevel({}), { timeLimitMs: 1 })).toThrow(TypeError);
    expect(() => solveLevel(lineLevel({}), { maxNodes: 0 })).toThrow(RangeError);
    expect(() => solveLevel(lineLevel({}), { maxNodes: 1.5 })).toThrow(RangeError);
  });
});

describe('exactness against a brute-force oracle', () => {
  it('matches exhaustive search on 300 deterministic random 3x3 boards', () => {
    let solvableCount = 0;
    let inconclusiveCount = 0;

    for (let seed = 1; seed <= 300; seed += 1) {
      const board = randomSmallBoard(seed);
      const expected = bruteForceOptimum(board);
      const result = solveBoard(board);
      if (result.status === 'inconclusive') {
        inconclusiveCount += 1;
        continue;
      }

      if (expected === null) {
        expect(result.status, `seed ${seed}`).toBe('unsolvable');
      } else {
        solvableCount += 1;
        const taps = expectOptimal(result, expected);
        expect(result.status, `seed ${seed}`).toBe('optimal');
        expect(computeSignal(applyTaps(board, taps)).allTargetsPowered, `seed ${seed}`).toBe(true);
      }
    }

    expect(solvableCount).toBeGreaterThan(10);
    expect(inconclusiveCount).toBe(0);
  });
});

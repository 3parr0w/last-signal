import { describe, expect, it } from 'vitest';

import { boardFrom } from '@/engine/__tests__/helpers';
import { computeSignal, type SignalResult } from '@/engine/signal';

function edgePairs(result: SignalResult): number[][] {
  return result.edges.map((edge) => [edge.from, edge.to]);
}

describe('computeSignal', () => {
  it('powers a simple straight path from source to target', () => {
    const board = boardFrom(3, 1, {
      '0,0': { type: 'source', rotation: 1 }, // opens E
      '1,0': { type: 'straight', rotation: 1 }, // opens E + W
      '2,0': { type: 'target', rotation: 3 }, // opens W
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0, 1, 2]));
    expect(edgePairs(signal)).toEqual([
      [0, 1],
      [1, 2],
    ]);
    expect(signal.targetsReached).toEqual([true]);
    expect(signal.allTargetsPowered).toBe(true);
  });

  it('follows a chain of corners', () => {
    const board = boardFrom(2, 2, {
      '0,0': { type: 'source', rotation: 1 }, // E
      '1,0': { type: 'corner', rotation: 2 }, // S + W
      '1,1': { type: 'target', rotation: 0 }, // N
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0, 1, 3]));
    expect(edgePairs(signal)).toEqual([
      [0, 1],
      [1, 3],
    ]);
    expect(signal.allTargetsPowered).toBe(true);
  });

  it('branches through a tee and powers both targets', () => {
    const board = boardFrom(3, 2, {
      '0,0': { type: 'source', rotation: 1 }, // E
      '1,0': { type: 'tee', rotation: 2 }, // E + S + W
      '2,0': { type: 'target', rotation: 3 }, // W
      '1,1': { type: 'target', rotation: 0 }, // N
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0, 1, 2, 4]));
    expect(edgePairs(signal)).toEqual([
      [0, 1],
      [1, 2],
      [1, 4],
    ]);
    // row-major target order: (2,0) then (1,1)
    expect(signal.targetsReached).toEqual([true, true]);
    expect(signal.allTargetsPowered).toBe(true);
  });

  it('handles a reachable loop without revisiting cells forever', () => {
    const board = boardFrom(3, 2, {
      '0,0': { type: 'source', rotation: 1 }, // E
      '1,0': { type: 'tee', rotation: 2 }, // E + S + W
      '2,0': { type: 'corner', rotation: 2 }, // S + W
      '2,1': { type: 'corner', rotation: 3 }, // N + W
      '1,1': { type: 'corner', rotation: 0 }, // N + E
    });

    const signal = computeSignal(board);

    // (0,1) at index 3 is the only empty cell
    expect(signal.powered).toEqual(new Set([0, 1, 2, 4, 5]));
    expect(edgePairs(signal)).toEqual([
      [0, 1],
      [1, 2],
      [1, 4],
      [2, 5],
      [4, 5],
    ]);
    expect(signal.edges).toHaveLength(5); // loop-closing edges are not duplicated
    expect(signal.targetsReached).toEqual([]);
    expect(signal.allTargetsPowered).toBe(false); // no targets at all
  });

  it('does not flow across mismatched neighbours', () => {
    const board = boardFrom(3, 1, {
      '0,0': { type: 'source', rotation: 1 }, // E
      '1,0': { type: 'straight', rotation: 0 }, // N + S, faces the wrong way
      '2,0': { type: 'target', rotation: 3 }, // W
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0]));
    expect(signal.edges).toEqual([]);
    expect(signal.targetsReached).toEqual([false]);
    expect(signal.allTargetsPowered).toBe(false);
  });

  it('stops at an obstacle', () => {
    const board = boardFrom(3, 1, {
      '0,0': { type: 'source', rotation: 1 },
      '1,0': { type: 'obstacle' },
      '2,0': { type: 'target', rotation: 3 },
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0]));
    expect(signal.edges).toEqual([]);
    expect(signal.targetsReached).toEqual([false]);
  });

  it('conducts through a locked tile that is oriented correctly', () => {
    const board = boardFrom(3, 1, {
      '0,0': { type: 'source', rotation: 1 },
      '1,0': { type: 'straight', rotation: 1, locked: true },
      '2,0': { type: 'target', rotation: 3 },
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0, 1, 2]));
    expect(signal.allTargetsPowered).toBe(true);
  });

  it('reports partial targets: one reached, one not', () => {
    const board = boardFrom(3, 2, {
      '0,0': { type: 'source', rotation: 1 },
      '1,0': { type: 'tee', rotation: 2 }, // E + S + W
      '2,0': { type: 'target', rotation: 3 }, // W -> reached
      '1,1': { type: 'target', rotation: 1 }, // E -> does not face the tee's S
    });

    const signal = computeSignal(board);

    expect(signal.targetsReached).toEqual([true, false]);
    expect(signal.allTargetsPowered).toBe(false);
  });

  it('powers nothing when the board has no source', () => {
    const board = boardFrom(2, 1, {
      '0,0': { type: 'straight', rotation: 1 },
      '1,0': { type: 'target', rotation: 3 },
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set());
    expect(signal.edges).toEqual([]);
    expect(signal.targetsReached).toEqual([false]);
    expect(signal.allTargetsPowered).toBe(false);
  });

  it('starts from every source on the board', () => {
    const board = boardFrom(4, 1, {
      '0,0': { type: 'source', rotation: 1 },
      '1,0': { type: 'straight', rotation: 1 },
      '2,0': { type: 'source', rotation: 1 },
      '3,0': { type: 'target', rotation: 3 },
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0, 1, 2, 3]));
    // the two sources do not link to each other: index 2 only opens E
    expect(edgePairs(signal)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(signal.allTargetsPowered).toBe(true);
  });

  it('powers only the source when its open side faces the board edge', () => {
    const board = boardFrom(2, 1, {
      '0,0': { type: 'source', rotation: 3 }, // faces W, off the board
      '1,0': { type: 'target', rotation: 3 },
    });

    const signal = computeSignal(board);

    expect(signal.powered).toEqual(new Set([0]));
    expect(signal.targetsReached).toEqual([false]);
  });

  it('does not mutate the board', () => {
    const board = boardFrom(3, 1, {
      '0,0': { type: 'source', rotation: 1 },
      '1,0': { type: 'straight', rotation: 1 },
      '2,0': { type: 'target', rotation: 3 },
    });
    const snapshot = JSON.stringify(board);

    computeSignal(board);

    expect(JSON.stringify(board)).toBe(snapshot);
  });
});

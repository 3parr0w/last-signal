import { describe, expect, it } from 'vitest';

import { boardFrom } from '@/engine/__tests__/helpers';
import { normalizedRotation, rotateTile } from '@/engine/rotation';
import { createTile, getConnections } from '@/engine/tiles';
import type { Board, Rotation, TileType } from '@/engine/types';

function rotateNTimes(board: Board, x: number, y: number, times: number): Board {
  let current = board;
  for (let i = 0; i < times; i += 1) {
    current = rotateTile(current, x, y);
  }
  return current;
}

describe('rotateTile', () => {
  it('rotates a corner 90° clockwise and leaves the original board untouched', () => {
    const board = boardFrom(2, 2, { '0,0': { type: 'corner', rotation: 0 } });
    const next = rotateTile(board, 0, 0);

    expect(next).not.toBe(board);
    expect(next.cells[0]).toBeDefined();
    expect(getConnections(next.cells[0]!)).toEqual(['E', 'S']);
    // the input board is unchanged
    expect(getConnections(board.cells[0]!)).toEqual(['N', 'E']);
  });

  it('does not share the cells array with the input board', () => {
    const board = boardFrom(1, 1, { '0,0': { type: 'tee', rotation: 0 } });
    const next = rotateTile(board, 0, 0);
    expect(next.cells).not.toBe(board.cells);
    expect(next.cells[0]).not.toBe(board.cells[0]);
  });

  it('refuses locked tiles and every non-rotatable type, returning the same board', () => {
    const board = boardFrom(3, 2, {
      '0,0': { type: 'straight', locked: true },
      '1,0': { type: 'corner', locked: true },
      '2,0': { type: 'tee', locked: true },
      '0,1': { type: 'cross' },
      '1,1': { type: 'source', rotation: 1 },
    });

    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      expect(rotateTile(board, x, y), `(${x},${y})`).toBe(board);
    }
  });

  it('refuses empty, obstacle, and target cells', () => {
    const board = boardFrom(2, 2, {
      '0,0': { type: 'empty' },
      '1,0': { type: 'obstacle' },
      '0,1': { type: 'target', rotation: 2 },
    });
    expect(rotateTile(board, 0, 0)).toBe(board);
    expect(rotateTile(board, 1, 0)).toBe(board);
    expect(rotateTile(board, 0, 1)).toBe(board);
  });

  it('returns the same board for coordinates outside the grid', () => {
    const board = boardFrom(2, 2, { '0,0': { type: 'corner' } });
    expect(rotateTile(board, -1, 0)).toBe(board);
    expect(rotateTile(board, 2, 0)).toBe(board);
    expect(rotateTile(board, 0, 2)).toBe(board);
    expect(rotateTile(board, 0.5, 0)).toBe(board);
  });

  it('returns to the original configuration after four rotations', () => {
    const types: TileType[] = ['corner', 'tee', 'straight'];
    for (const type of types) {
      const board = boardFrom(1, 1, { '0,0': { type } });
      expect(rotateNTimes(board, 0, 0, 4), type).toEqual(board);
    }
  });

  it('returns a straight tile to its original picture after two rotations', () => {
    const board = boardFrom(1, 1, { '0,0': { type: 'straight' } });
    expect(getConnections(rotateTile(board, 0, 0).cells[0]!)).toEqual(['E', 'W']);
    const twice = rotateNTimes(board, 0, 0, 2);
    // rotation counter is 2, but the connection picture is identical to rotation 0
    expect(twice.cells[0]?.rotation).toBe(2);
    expect(getConnections(twice.cells[0]!)).toEqual(getConnections(board.cells[0]!));
  });

  it('advances only the tapped tile', () => {
    const board = boardFrom(2, 1, {
      '0,0': { type: 'corner', rotation: 0 },
      '1,0': { type: 'tee', rotation: 0 },
    });
    const next = rotateTile(board, 0, 0);
    expect(next.cells[0]).toEqual(createTile('corner', 1));
    expect(next.cells[1]).toBe(board.cells[1]);
  });
});

describe('normalizedRotation', () => {
  it('collapses a straight tile to 0 or 1', () => {
    expect(normalizedRotation(createTile('straight', 0))).toBe(0);
    expect(normalizedRotation(createTile('straight', 1))).toBe(1);
    expect(normalizedRotation(createTile('straight', 2))).toBe(0);
    expect(normalizedRotation(createTile('straight', 3))).toBe(1);
  });

  it('keeps all four states for corner and tee', () => {
    for (const rotation of [0, 1, 2, 3] as const) {
      expect(normalizedRotation(createTile('corner', rotation))).toBe(rotation);
      expect(normalizedRotation(createTile('tee', rotation))).toBe(rotation);
    }
  });

  it('collapses cross, empty and obstacle to 0', () => {
    for (const rotation of [0, 1, 2, 3] as const) {
      expect(normalizedRotation(createTile('cross', rotation))).toBe(0);
      expect(normalizedRotation(createTile('empty', rotation))).toBe(0);
      expect(normalizedRotation(createTile('obstacle', rotation))).toBe(0);
    }
  });

  it('keeps the direction of source and target intact', () => {
    for (const rotation of [0, 1, 2, 3] as Rotation[]) {
      expect(normalizedRotation(createTile('source', rotation))).toBe(rotation);
      expect(normalizedRotation(createTile('target', rotation))).toBe(rotation);
    }
  });
});

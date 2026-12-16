import { describe, expect, it } from 'vitest';

import { boardFrom } from '@/engine/__tests__/helpers';
import { cellCoords, cellIndexOf, createBoard, isInBounds, tileAt } from '@/engine/board';
import { createTile } from '@/engine/tiles';

describe('createBoard', () => {
  it('copies the cells array instead of aliasing the caller’s array', () => {
    const cells = [createTile('empty'), createTile('cross')];
    const board = createBoard(2, 1, cells);
    cells.push(createTile('obstacle'));
    expect(board.cells).toHaveLength(2);
  });

  it('rejects an invalid width, height, or cell count', () => {
    expect(() => createBoard(0, 2, [])).toThrow(/width/);
    expect(() => createBoard(2, 0, [])).toThrow(/height/);
    expect(() => createBoard(1.5, 2, [])).toThrow(/width/);
    expect(() => createBoard(2, 2, [createTile('empty')])).toThrow(/expected 4/);
  });
});

describe('cell indexing', () => {
  it('is row-major: index = y * width + x', () => {
    const board = boardFrom(3, 2, {
      '0,0': { type: 'source', rotation: 1 },
      '2,1': { type: 'target', rotation: 3 },
    });

    expect(cellIndexOf(board, 0, 0)).toBe(0);
    expect(cellIndexOf(board, 2, 1)).toBe(5);
    expect(tileAt(board, 0, 0)?.type).toBe('source');
    expect(tileAt(board, 2, 1)?.type).toBe('target');
    expect(tileAt(board, 1, 0)?.type).toBe('empty');
  });

  it('round-trips coordinates through cellCoords', () => {
    const board = boardFrom(4, 3, {});
    for (let y = 0; y < board.height; y += 1) {
      for (let x = 0; x < board.width; x += 1) {
        expect(cellCoords(board, cellIndexOf(board, x, y))).toEqual({ x, y });
      }
    }
  });

  it('treats out-of-bounds coordinates as absent', () => {
    const board = boardFrom(2, 2, {});
    expect(isInBounds(board, 0, 0)).toBe(true);
    expect(isInBounds(board, 2, 0)).toBe(false);
    expect(isInBounds(board, -1, 0)).toBe(false);
    expect(isInBounds(board, 0.5, 0)).toBe(false);
    expect(tileAt(board, 5, 5)).toBeUndefined();
  });
});

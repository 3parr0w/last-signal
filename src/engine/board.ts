import type { Board, CellId, Tile } from '@/engine/types';

/**
 * Boards store cells in a flat, row-major array: index = y * width + x (D-11).
 * That keeps signal propagation and the solver on plain array indexing instead of
 * nested allocations, and makes a cell id directly usable as a Set key.
 */
export function createBoard(width: number, height: number, cells: readonly Tile[]): Board {
  if (!Number.isInteger(width) || width < 1) {
    throw new Error(`Invalid board width: ${width}`);
  }
  if (!Number.isInteger(height) || height < 1) {
    throw new Error(`Invalid board height: ${height}`);
  }
  if (cells.length !== width * height) {
    throw new Error(
      `Board has ${cells.length} cells, expected ${width * height} for ${width}x${height}`,
    );
  }
  return { width, height, cells: cells.slice() };
}

export function isInBounds(board: Board, x: number, y: number): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= 0 &&
    y >= 0 &&
    x < board.width &&
    y < board.height
  );
}

export function cellIndexOf(board: Board, x: number, y: number): CellId {
  return y * board.width + x;
}

export function cellCoords(board: Board, index: CellId): { x: number; y: number } {
  return { x: index % board.width, y: Math.floor(index / board.width) };
}

export function tileAt(board: Board, x: number, y: number): Tile | undefined {
  if (!isInBounds(board, x, y)) return undefined;
  return board.cells[cellIndexOf(board, x, y)];
}

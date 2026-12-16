import { cellIndexOf, isInBounds } from '@/engine/board';
import { DISTINCT_ROTATIONS, isRotatable } from '@/engine/tiles';
import type { Board, Rotation, Tile } from '@/engine/types';

/**
 * Collapse rotations that produce the same connections, so a straight tile reports
 * 0 or 1 instead of 0..3. `source` and `target` keep their rotation: for them the
 * rotation is the direction of the single open side (D-12).
 */
export function normalizedRotation(tile: Tile): Rotation {
  return (tile.rotation % DISTINCT_ROTATIONS[tile.type]) as Rotation;
}

/**
 * Rotate the tile at (x, y) 90 degrees clockwise and return a new board.
 *
 * Immutable: the input board is untouched. Locked tiles, `cross`, `source`,
 * `target`, `empty` and `obstacle` cannot rotate, and for those — or coordinates
 * outside the board — the very same board instance is returned, so callers can use
 * reference equality (`rotated === board`) to detect a no-op tap (T1.4 relies on it).
 */
export function rotateTile(board: Board, x: number, y: number): Board {
  if (!isInBounds(board, x, y)) return board;

  const index = cellIndexOf(board, x, y);
  const tile = board.cells[index];
  if (!tile || !isRotatable(tile)) return board;

  const rotated: Tile = { ...tile, rotation: ((tile.rotation + 1) % 4) as Rotation };
  const cells = board.cells.slice();
  cells[index] = rotated;

  return { ...board, cells };
}

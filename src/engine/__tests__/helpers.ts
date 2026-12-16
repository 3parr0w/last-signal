import { createBoard } from '@/engine/board';
import { createTile } from '@/engine/tiles';
import type { Board, Rotation, Tile, TileType } from '@/engine/types';

export interface Placement {
  type: TileType;
  rotation?: Rotation;
  locked?: boolean;
}

/**
 * Test-only helper: builds a board of `empty` tiles and overwrites the given cells.
 * Keys are "x,y". Throws on out-of-bounds keys so a typo in a fixture fails loudly.
 */
export function boardFrom(
  width: number,
  height: number,
  placements: Record<string, Placement>,
): Board {
  const cells: Tile[] = Array.from({ length: width * height }, () => createTile('empty'));

  for (const [key, placement] of Object.entries(placements)) {
    const parts = key.split(',');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height
    ) {
      throw new Error(`Placement out of bounds: ${key} on ${width}x${height}`);
    }
    cells[y * width + x] = createTile(
      placement.type,
      placement.rotation ?? 0,
      placement.locked ?? false,
    );
  }

  return createBoard(width, height, cells);
}

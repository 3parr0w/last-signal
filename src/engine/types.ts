/**
 * Shared engine types. Pure data only: no React, React Native or Expo imports are
 * allowed anywhere under `src/engine` (enforced by eslint.config.js, see D-03).
 */

export type Direction = 'N' | 'E' | 'S' | 'W';

/** Clockwise order, starting at north. */
export const DIRECTIONS: readonly Direction[] = ['N', 'E', 'S', 'W'];

/** Quarter turns clockwise from the tile's base orientation. */
export type Rotation = 0 | 1 | 2 | 3;

export const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3];

export type TileType =
  | 'straight'
  | 'corner'
  | 'tee'
  | 'cross'
  | 'source'
  | 'target'
  | 'empty'
  | 'obstacle';

export const TILE_TYPES: readonly TileType[] = [
  'straight',
  'corner',
  'tee',
  'cross',
  'source',
  'target',
  'empty',
  'obstacle',
];

export interface Tile {
  readonly type: TileType;

  /**
   * Quarter turns clockwise from the base orientation.
   *
   * For `source` and `target` this is not decoration: such a tile has exactly one open
   * side and `rotation` selects it (0 = N, 1 = E, 2 = S, 3 = W). Both tile types are
   * fixed in place and are never rotated by gameplay (see D-12).
   */
  readonly rotation: Rotation;

  /** Locked tiles cannot be rotated by gameplay. */
  readonly locked: boolean;
}

export interface Board {
  readonly width: number;
  readonly height: number;
  /** Row-major: index = y * width + x. See board.ts. */
  readonly cells: readonly Tile[];
}

/** Zero-based index of a cell in `Board.cells` (y * width + x). */
export type CellId = number;

import {
  DIRECTIONS,
  ROTATIONS,
  TILE_TYPES,
  type Direction,
  type Rotation,
  type Tile,
  type TileType,
} from '@/engine/types';

/**
 * Base orientation (rotation 0) for every tile type.
 *
 * `source` and `target` each have a single open side. Their base orientation points
 * north; rotating the base by `rotation` quarter turns points it at N/E/S/W, which is
 * how the level schema encodes a source/target `direction` (D-12).
 */
const BASE_CONNECTIONS: Record<TileType, readonly Direction[]> = {
  straight: ['N', 'S'],
  corner: ['N', 'E'],
  tee: ['N', 'E', 'W'],
  cross: ['N', 'E', 'S', 'W'],
  source: ['N'],
  target: ['N'],
  empty: [],
  obstacle: [],
};

/**
 * How many genuinely different rotation states each tile type has.
 * A straight tile repeats every two quarter turns, so 0 and 2 are the same picture.
 */
export const DISTINCT_ROTATIONS: Record<TileType, number> = {
  straight: 2,
  corner: 4,
  tee: 4,
  cross: 1,
  source: 4,
  target: 4,
  empty: 1,
  obstacle: 1,
};

const ROTATABLE_TYPES: ReadonlySet<TileType> = new Set<TileType>(['straight', 'corner', 'tee']);

const NEXT_DIRECTION: Record<Direction, Direction> = {
  N: 'E',
  E: 'S',
  S: 'W',
  W: 'N',
};

/** Rotate a direction clockwise by `steps` quarter turns (negative values allowed). */
export function rotateDirection(direction: Direction, steps: number): Direction {
  let result = direction;
  const turns = ((steps % 4) + 4) % 4;
  for (let i = 0; i < turns; i += 1) {
    result = NEXT_DIRECTION[result];
  }
  return result;
}

export function opposite(direction: Direction): Direction {
  return rotateDirection(direction, 2);
}

export function createTile(type: TileType, rotation: Rotation = 0, locked = false): Tile {
  return { type, rotation, locked };
}

export function isRotatable(tile: Tile): boolean {
  return ROTATABLE_TYPES.has(tile.type) && !tile.locked;
}

function buildConnectionTable(): Record<TileType, readonly (readonly Direction[])[]> {
  const table = {} as Record<TileType, readonly (readonly Direction[])[]>;
  for (const type of TILE_TYPES) {
    table[type] = ROTATIONS.map((rotation) => {
      const open = new Set<Direction>();
      for (const base of BASE_CONNECTIONS[type]) {
        open.add(rotateDirection(base, rotation));
      }
      return DIRECTIONS.filter((direction) => open.has(direction));
    });
  }
  return table;
}

const CONNECTIONS = buildConnectionTable();

/**
 * Sides that are open for the tile's current rotation, in N/E/S/W order.
 * The returned array is a fresh copy; callers may keep or mutate it safely.
 */
export function getConnections(tile: Tile): Direction[] {
  const byRotation = CONNECTIONS[tile.type];
  const connections = byRotation[tile.rotation % 4];
  return connections ? [...connections] : [];
}

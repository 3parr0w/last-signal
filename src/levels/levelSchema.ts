import { createBoard, tileAt } from '../engine/board';
import { createTile, getConnections, isRotatable, opposite } from '../engine/tiles';
import {
  DIRECTIONS,
  ROTATIONS,
  type Board,
  type Direction,
  type Rotation,
  type Tile,
  type TileType,
} from '../engine/types';

/**
 * Level JSON schema and structural validator (T2.1a).
 *
 * This module is pure data + validation: no React Native, no I/O, no randomness.
 * Semantic checks that need the solver (is the level solvable, does `optimalMoves`
 * match the solver's optimum) belong to T2.1b and are deliberately not here.
 */

export const MIN_LEVEL_ID = 1;
export const MAX_LEVEL_ID = 100;
export const MIN_BOARD_SIZE = 2;
export const MAX_BOARD_SIZE = 12;

/** Tile types allowed in the level's `tiles` list; terminals have their own fields. */
export type LevelTileType = Exclude<TileType, 'source' | 'target'>;

const LEVEL_TILE_TYPES: readonly LevelTileType[] = [
  'straight',
  'corner',
  'tee',
  'cross',
  'empty',
  'obstacle',
];

const DIRECTION_ROTATION: Record<Direction, Rotation> = { N: 0, E: 1, S: 2, W: 3 };

const DELTAS: Record<Direction, { readonly dx: number; readonly dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

/** A source or target and the single side through which it emits / accepts energy. */
export interface LevelTerminal {
  readonly x: number;
  readonly y: number;
  readonly direction: Direction;
}

/** One cell in a level's sparse tile list. Unlisted cells are `empty`. */
export interface LevelTile {
  readonly x: number;
  readonly y: number;
  readonly type: LevelTileType;
  /** Quarter turns clockwise from the tile's base orientation (0..3). */
  readonly rotation: Rotation;
  /** Locked tiles cannot be rotated by gameplay. */
  readonly locked: boolean;
}

export interface LevelDefinition {
  /** Stable numeric id in 1..MAX_LEVEL_ID. */
  readonly id: number;
  readonly width: number;
  readonly height: number;
  /** Exactly one source per level. */
  readonly source: LevelTerminal;
  /** At least one target per level. */
  readonly targets: readonly LevelTerminal[];
  /**
   * Non-terminal cells. A JSON author may omit `rotation` (default 0) and `locked`
   * (default `false`); `validateLevel` fills them in. Every board cell not listed
   * here is `empty`.
   */
  readonly tiles: readonly LevelTile[];
  /** Optimal tap count; the solver computes the real value in T2.2/T2.1b. */
  readonly optimalMoves: number;
  /** Star-2 move limit; must be at least `optimalMoves` (D-14). */
  readonly recommendedMoves: number;
}

export interface LevelIssue {
  /** Where the problem is, e.g. `targets[0].direction` or `tiles[2].rotation`. */
  readonly path: string;
  readonly message: string;
}

export type LevelValidationResult =
  | { readonly ok: true; readonly level: LevelDefinition }
  | { readonly ok: false; readonly issues: readonly LevelIssue[] };

interface BoardBounds {
  readonly width: number;
  readonly height: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDirection(value: unknown): value is Direction {
  return typeof value === 'string' && (DIRECTIONS as readonly string[]).includes(value);
}

function readBoundedInteger(
  value: unknown,
  path: string,
  min: number,
  max: number,
  issues: LevelIssue[],
): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    issues.push({ path, message: `must be an integer between ${min} and ${max}` });
    return null;
  }
  return value;
}

function readPositiveInteger(value: unknown, path: string, issues: LevelIssue[]): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    issues.push({ path, message: 'must be an integer of at least 1' });
    return null;
  }
  return value;
}

function readTerminal(
  value: unknown,
  path: string,
  bounds: BoardBounds | null,
  issues: LevelIssue[],
): LevelTerminal | null {
  if (!isRecord(value)) {
    issues.push({ path, message: 'must be an object with x, y and direction' });
    return null;
  }

  let ok = true;
  let x = 0;
  let y = 0;
  let direction: Direction = 'N';

  if (typeof value.x === 'number' && Number.isInteger(value.x)) x = value.x;
  else {
    issues.push({ path: `${path}.x`, message: 'must be an integer' });
    ok = false;
  }
  if (typeof value.y === 'number' && Number.isInteger(value.y)) y = value.y;
  else {
    issues.push({ path: `${path}.y`, message: 'must be an integer' });
    ok = false;
  }
  if (isDirection(value.direction)) direction = value.direction;
  else {
    issues.push({ path: `${path}.direction`, message: 'must be N, E, S or W' });
    ok = false;
  }

  if (ok && bounds !== null && (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height)) {
    issues.push({
      path,
      message: `position (${x}, ${y}) is outside the ${bounds.width}x${bounds.height} board`,
    });
    ok = false;
  }

  return ok ? { x, y, direction } : null;
}

function readTargets(
  value: unknown,
  bounds: BoardBounds | null,
  issues: LevelIssue[],
): LevelTerminal[] | null {
  if (!Array.isArray(value)) {
    issues.push({ path: 'targets', message: 'must be an array with at least one target' });
    return null;
  }
  if (value.length === 0) {
    issues.push({ path: 'targets', message: 'must contain at least one target' });
    return null;
  }

  const targets: LevelTerminal[] = [];
  value.forEach((raw, index) => {
    const target = readTerminal(raw, `targets[${index}]`, bounds, issues);
    if (target !== null) targets.push(target);
  });
  return targets;
}

function readLevelTile(
  value: unknown,
  path: string,
  bounds: BoardBounds | null,
  issues: LevelIssue[],
): LevelTile | null {
  if (!isRecord(value)) {
    issues.push({ path, message: 'must be an object' });
    return null;
  }

  let ok = true;
  let x = 0;
  let y = 0;

  if (typeof value.x === 'number' && Number.isInteger(value.x)) x = value.x;
  else {
    issues.push({ path: `${path}.x`, message: 'must be an integer' });
    ok = false;
  }
  if (typeof value.y === 'number' && Number.isInteger(value.y)) y = value.y;
  else {
    issues.push({ path: `${path}.y`, message: 'must be an integer' });
    ok = false;
  }

  if (ok && bounds !== null && (x < 0 || y < 0 || x >= bounds.width || y >= bounds.height)) {
    issues.push({
      path,
      message: `position (${x}, ${y}) is outside the ${bounds.width}x${bounds.height} board`,
    });
    ok = false;
  }

  let type: LevelTileType | null = null;
  if (
    typeof value.type === 'string' &&
    (LEVEL_TILE_TYPES as readonly string[]).includes(value.type)
  ) {
    type = value.type as LevelTileType;
  } else if (value.type === 'source' || value.type === 'target') {
    issues.push({
      path: `${path}.type`,
      message: 'source and target cells are declared in the source/targets fields, not in tiles',
    });
    ok = false;
  } else {
    issues.push({
      path: `${path}.type`,
      message: `must be one of ${LEVEL_TILE_TYPES.join(', ')}`,
    });
    ok = false;
  }

  let rotation: Rotation = 0;
  if (value.rotation !== undefined) {
    if (
      typeof value.rotation === 'number' &&
      Number.isInteger(value.rotation) &&
      value.rotation >= 0 &&
      value.rotation <= 3
    ) {
      rotation = value.rotation as Rotation;
    } else {
      issues.push({ path: `${path}.rotation`, message: 'must be an integer 0, 1, 2 or 3' });
      ok = false;
    }
  }

  let locked = false;
  if (value.locked !== undefined) {
    if (typeof value.locked === 'boolean') locked = value.locked;
    else {
      issues.push({ path: `${path}.locked`, message: 'must be a boolean' });
      ok = false;
    }
  }

  if (!ok || type === null) return null;
  return { x, y, type, rotation, locked };
}

function readTiles(
  value: unknown,
  bounds: BoardBounds | null,
  issues: LevelIssue[],
): LevelTile[] | null {
  if (!Array.isArray(value)) {
    issues.push({ path: 'tiles', message: 'must be an array (use [] when every cell is empty)' });
    return null;
  }

  const tiles: LevelTile[] = [];
  value.forEach((raw, index) => {
    const tile = readLevelTile(raw, `tiles[${index}]`, bounds, issues);
    if (tile !== null) tiles.push(tile);
  });
  return tiles;
}

function pointsInside(
  width: number,
  height: number,
  x: number,
  y: number,
  direction: Direction,
): boolean {
  const delta = DELTAS[direction];
  const nx = x + delta.dx;
  const ny = y + delta.dy;
  return nx >= 0 && ny >= 0 && nx < width && ny < height;
}

/**
 * Could this tile, in some allowed rotation, offer a connection on `side`?
 * Locked and non-rotatable tiles keep their current orientation.
 */
function canConnectToward(tile: Tile, side: Direction): boolean {
  if (isRotatable(tile)) {
    return ROTATIONS.some((rotation) =>
      getConnections(createTile(tile.type, rotation)).includes(side),
    );
  }
  return getConnections(tile).includes(side);
}

/**
 * Validate the *structure* of an untrusted level JSON value. Never throws on bad
 * data: callers get either the normalized level or a list of issues (T2.1a).
 *
 * Structural rules:
 * - field types and ranges (id 1..100, board size 2..12, rotation 0..3, moves >= 1);
 * - one `source`, at least one `target`, no duplicate positions;
 * - every source/target direction points into the board;
 * - every target has at least one neighbor that can connect to its open side.
 *
 * Not checked here (T2.1b, needs the solver): solvability, whether `optimalMoves` is
 * the real optimum, and whether the level is unsolved in its initial state.
 */
export function validateLevel(input: unknown): LevelValidationResult {
  const issues: LevelIssue[] = [];

  if (!isRecord(input)) {
    return { ok: false, issues: [{ path: '', message: 'level must be a JSON object' }] };
  }

  const id = readBoundedInteger(input.id, 'id', MIN_LEVEL_ID, MAX_LEVEL_ID, issues);
  const width = readBoundedInteger(input.width, 'width', MIN_BOARD_SIZE, MAX_BOARD_SIZE, issues);
  const height = readBoundedInteger(input.height, 'height', MIN_BOARD_SIZE, MAX_BOARD_SIZE, issues);
  const optimalMoves = readPositiveInteger(input.optimalMoves, 'optimalMoves', issues);
  const recommendedMoves = readPositiveInteger(input.recommendedMoves, 'recommendedMoves', issues);

  if (optimalMoves !== null && recommendedMoves !== null && recommendedMoves < optimalMoves) {
    issues.push({
      path: 'recommendedMoves',
      message: 'must be greater than or equal to optimalMoves',
    });
  }

  const bounds: BoardBounds | null = width !== null && height !== null ? { width, height } : null;

  const source = readTerminal(input.source, 'source', bounds, issues);
  const targets = readTargets(input.targets, bounds, issues);
  const tiles = readTiles(input.tiles, bounds, issues);

  if (
    issues.length > 0 ||
    id === null ||
    width === null ||
    height === null ||
    source === null ||
    targets === null ||
    tiles === null ||
    optimalMoves === null ||
    recommendedMoves === null
  ) {
    return { ok: false, issues };
  }

  const level: LevelDefinition = {
    id,
    width,
    height,
    source,
    targets,
    tiles,
    optimalMoves,
    recommendedMoves,
  };

  // Every position may hold at most one thing: source, target or tile.
  const occupiedBy = new Map<number, string>();
  const claim = (position: { readonly x: number; readonly y: number }, path: string): void => {
    const index = position.y * width + position.x;
    const existing = occupiedBy.get(index);
    if (existing !== undefined) {
      issues.push({
        path,
        message: `position (${position.x}, ${position.y}) is already used by ${existing}`,
      });
      return;
    }
    occupiedBy.set(index, path);
  };

  claim(source, 'source');
  targets.forEach((target, index) => claim(target, `targets[${index}]`));
  tiles.forEach((tile, index) => claim(tile, `tiles[${index}]`));

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  if (!pointsInside(width, height, source.x, source.y, source.direction)) {
    issues.push({ path: 'source.direction', message: 'points outside the board' });
  }

  const board = levelToBoard(level);
  targets.forEach((target, index) => {
    if (!pointsInside(width, height, target.x, target.y, target.direction)) {
      issues.push({ path: `targets[${index}].direction`, message: 'points outside the board' });
      return;
    }

    const delta = DELTAS[target.direction];
    const neighbor = tileAt(board, target.x + delta.dx, target.y + delta.dy);
    if (neighbor === undefined || !canConnectToward(neighbor, opposite(target.direction))) {
      issues.push({
        path: `targets[${index}]`,
        message: 'has no neighbor that can connect to its open side',
      });
    }
  });

  if (issues.length > 0) {
    return { ok: false, issues };
  }

  return { ok: true, level };
}

/** Rotation that points a `source`/`target` tile's single open side at `direction`. */
export function directionToRotation(direction: Direction): Rotation {
  return DIRECTION_ROTATION[direction];
}

/**
 * Convert a validated level into the engine's flat `Board`.
 *
 * Cells not listed in `level.tiles` become `empty`. Source and target tiles are
 * created fixed (`locked: true`) with their rotation taken from `direction` (D-12).
 * The function assumes the level passed `validateLevel`: positions are unique and
 * inside the board.
 */
export function levelToBoard(level: LevelDefinition): Board {
  const cells: Tile[] = Array.from({ length: level.width * level.height }, () =>
    createTile('empty'),
  );

  for (const tile of level.tiles) {
    cells[tile.y * level.width + tile.x] = createTile(tile.type, tile.rotation, tile.locked);
  }

  cells[level.source.y * level.width + level.source.x] = createTile(
    'source',
    DIRECTION_ROTATION[level.source.direction],
    true,
  );
  for (const target of level.targets) {
    cells[target.y * level.width + target.x] = createTile(
      'target',
      DIRECTION_ROTATION[target.direction],
      true,
    );
  }

  return createBoard(level.width, level.height, cells);
}

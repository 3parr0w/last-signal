import { describe, expect, it } from 'vitest';

import { computeSignal } from '@/engine/signal';
import {
  directionToRotation,
  levelToBoard,
  MAX_BOARD_SIZE,
  MAX_LEVEL_ID,
  MIN_BOARD_SIZE,
  MIN_LEVEL_ID,
  validateLevel,
  type LevelDefinition,
} from '@/levels/levelSchema';

interface RawLevel {
  id?: unknown;
  width?: unknown;
  height?: unknown;
  optimalMoves?: unknown;
  recommendedMoves?: unknown;
  source?: unknown;
  targets?: unknown;
  tiles?: unknown;
}

/** A valid 3x3 level, unsolved at load: the middle straight tile needs one tap. */
function rawLevel(): RawLevel {
  return {
    id: 1,
    width: 3,
    height: 3,
    optimalMoves: 1,
    recommendedMoves: 2,
    source: { x: 0, y: 1, direction: 'E' },
    targets: [{ x: 2, y: 1, direction: 'W' }],
    tiles: [{ x: 1, y: 1, type: 'straight', rotation: 0, locked: false }],
  };
}

function expectValid(input: unknown): LevelDefinition {
  const result = validateLevel(input);
  if (!result.ok) {
    throw new Error(`expected a valid level, got: ${JSON.stringify(result.issues)}`);
  }
  return result.level;
}

function expectInvalid(input: unknown, expectedPath?: string): void {
  const result = validateLevel(input);
  expect(result.ok).toBe(false);
  if (result.ok) return;
  expect(result.issues.length).toBeGreaterThan(0);
  if (expectedPath !== undefined) {
    expect(result.issues.map((issue) => issue.path)).toContain(expectedPath);
  }
}

describe('validateLevel — valid input', () => {
  it('accepts a valid level and fills tile defaults', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'corner' }];

    const level = expectValid(raw);

    expect(level).toEqual({
      id: 1,
      width: 3,
      height: 3,
      optimalMoves: 1,
      recommendedMoves: 2,
      source: { x: 0, y: 1, direction: 'E' },
      targets: [{ x: 2, y: 1, direction: 'W' }],
      tiles: [{ x: 1, y: 1, type: 'corner', rotation: 0, locked: false }],
    });
  });

  it('keeps explicit rotation and locked values', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: 1, locked: true }];

    const level = expectValid(raw);

    expect(level.tiles).toEqual([{ x: 1, y: 1, type: 'corner', rotation: 1, locked: true }]);
  });

  it('allows recommendedMoves equal to optimalMoves', () => {
    const raw = rawLevel();
    raw.optimalMoves = 4;
    raw.recommendedMoves = 4;

    expect(expectValid(raw).recommendedMoves).toBe(4);
  });

  it('accepts the id and board-size boundaries', () => {
    expectValid({
      id: MIN_LEVEL_ID,
      width: MIN_BOARD_SIZE,
      height: MIN_BOARD_SIZE,
      optimalMoves: 1,
      recommendedMoves: 1,
      source: { x: 0, y: 0, direction: 'E' },
      targets: [{ x: 1, y: 0, direction: 'W' }],
      tiles: [],
    });
    expectValid({
      id: MAX_LEVEL_ID,
      width: MAX_BOARD_SIZE,
      height: MAX_BOARD_SIZE,
      optimalMoves: 1,
      recommendedMoves: 1,
      source: { x: 0, y: 0, direction: 'E' },
      targets: [{ x: 1, y: 0, direction: 'W' }],
      tiles: [{ x: MAX_BOARD_SIZE - 1, y: MAX_BOARD_SIZE - 1, type: 'obstacle' }],
    });
  });

  it('accepts every non-terminal tile type in tiles', () => {
    const types = ['straight', 'corner', 'tee', 'cross', 'empty', 'obstacle'] as const;

    for (const type of types) {
      const raw = rawLevel();
      raw.tiles = [
        { x: 1, y: 1, type: 'straight', rotation: 0 },
        { x: 1, y: 0, type },
      ];
      expectValid(raw);
    }
  });

  it('treats an empty tile entry as an ordinary empty cell', () => {
    const raw = rawLevel();
    raw.tiles = [
      { x: 1, y: 1, type: 'straight', rotation: 0 },
      { x: 1, y: 0, type: 'empty', rotation: 3 },
    ];

    const level = expectValid(raw);

    expect(levelToBoard(level).cells[1]).toEqual({
      type: 'empty',
      rotation: 3,
      locked: false,
    });
  });

  it('accepts a target whose only neighbor is the source, facing it', () => {
    const raw = rawLevel();
    raw.source = { x: 0, y: 1, direction: 'E' };
    raw.targets = [{ x: 1, y: 1, direction: 'W' }];
    raw.tiles = [];

    expectValid(raw);
  });

  it('accepts a locked tile that already faces the target', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'straight', rotation: 1, locked: true }];

    expectValid(raw);
  });

  it('accepts an unlocked tile that can be rotated to face the target', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'straight', rotation: 0, locked: false }];

    expectValid(raw);
  });
});

describe('validateLevel — malformed input never throws', () => {
  it.each([null, undefined, [], 'level', 42, true])('rejects non-object input: %j', (input) => {
    expectInvalid(input);
  });

  it('reports a missing field instead of throwing', () => {
    const result = validateLevel({});

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['id', 'width', 'height', 'optimalMoves', 'recommendedMoves']),
    );
  });
});

type Mutation = (raw: RawLevel) => void;

interface InvalidFieldCase {
  name: string;
  mutate: Mutation;
  path: string;
}

const invalidFieldCases: readonly InvalidFieldCase[] = [
  { name: 'id below range', mutate: (raw) => (raw.id = 0), path: 'id' },
  { name: 'id above range', mutate: (raw) => (raw.id = 101), path: 'id' },
  { name: 'non-integer id', mutate: (raw) => (raw.id = 1.5), path: 'id' },
  { name: 'string id', mutate: (raw) => (raw.id = '1'), path: 'id' },
  { name: 'width too small', mutate: (raw) => (raw.width = 1), path: 'width' },
  { name: 'width too large', mutate: (raw) => (raw.width = 13), path: 'width' },
  { name: 'non-integer width', mutate: (raw) => (raw.width = 2.5), path: 'width' },
  { name: 'height too small', mutate: (raw) => (raw.height = 1), path: 'height' },
  { name: 'height too large', mutate: (raw) => (raw.height = 13), path: 'height' },
  { name: 'zero optimalMoves', mutate: (raw) => (raw.optimalMoves = 0), path: 'optimalMoves' },
  {
    name: 'non-integer optimalMoves',
    mutate: (raw) => (raw.optimalMoves = 1.5),
    path: 'optimalMoves',
  },
  {
    name: 'recommendedMoves below optimalMoves',
    mutate: (raw) => {
      raw.optimalMoves = 5;
      raw.recommendedMoves = 4;
    },
    path: 'recommendedMoves',
  },
  {
    name: 'zero recommendedMoves',
    mutate: (raw) => (raw.recommendedMoves = 0),
    path: 'recommendedMoves',
  },
  { name: 'missing source', mutate: (raw) => delete raw.source, path: 'source' },
  { name: 'non-object source', mutate: (raw) => (raw.source = 'north'), path: 'source' },
  {
    name: 'non-integer source x',
    mutate: (raw) => (raw.source = { x: 1.5, y: 1, direction: 'E' }),
    path: 'source.x',
  },
  {
    name: 'non-integer source y',
    mutate: (raw) => (raw.source = { x: 0, y: '1', direction: 'E' }),
    path: 'source.y',
  },
  {
    name: 'invalid source direction',
    mutate: (raw) => (raw.source = { x: 0, y: 1, direction: 'X' }),
    path: 'source.direction',
  },
  {
    name: 'lowercase source direction',
    mutate: (raw) => (raw.source = { x: 0, y: 1, direction: 'e' }),
    path: 'source.direction',
  },
  {
    name: 'source outside the board',
    mutate: (raw) => (raw.source = { x: 3, y: 1, direction: 'E' }),
    path: 'source',
  },
  { name: 'missing targets', mutate: (raw) => delete raw.targets, path: 'targets' },
  { name: 'non-array targets', mutate: (raw) => (raw.targets = {}), path: 'targets' },
  { name: 'empty targets', mutate: (raw) => (raw.targets = []), path: 'targets' },
  { name: 'non-object target', mutate: (raw) => (raw.targets = ['west']), path: 'targets[0]' },
  {
    name: 'non-integer target x',
    mutate: (raw) => (raw.targets = [{ x: '2', y: 1, direction: 'W' }]),
    path: 'targets[0].x',
  },
  {
    name: 'invalid target direction',
    mutate: (raw) => (raw.targets = [{ x: 2, y: 1, direction: 'west' }]),
    path: 'targets[0].direction',
  },
  {
    name: 'target outside the board',
    mutate: (raw) => (raw.targets = [{ x: 2, y: 3, direction: 'W' }]),
    path: 'targets[0]',
  },
  { name: 'missing tiles', mutate: (raw) => delete raw.tiles, path: 'tiles' },
  { name: 'non-array tiles', mutate: (raw) => (raw.tiles = 'straight'), path: 'tiles' },
  { name: 'non-object tile', mutate: (raw) => (raw.tiles = ['straight']), path: 'tiles[0]' },
  {
    name: 'non-integer tile x',
    mutate: (raw) => (raw.tiles = [{ x: '1', y: 1, type: 'corner' }]),
    path: 'tiles[0].x',
  },
  {
    name: 'non-integer tile y',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1.5, type: 'corner' }]),
    path: 'tiles[0].y',
  },
  {
    name: 'tile outside the board',
    mutate: (raw) => (raw.tiles = [{ x: 3, y: 1, type: 'corner' }]),
    path: 'tiles[0]',
  },
  {
    name: 'negative tile coordinate',
    mutate: (raw) => (raw.tiles = [{ x: -1, y: 1, type: 'corner' }]),
    path: 'tiles[0]',
  },
  {
    name: 'unknown tile type',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'diagonal' }]),
    path: 'tiles[0].type',
  },
  {
    name: 'non-string tile type',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 7 }]),
    path: 'tiles[0].type',
  },
  {
    name: 'source in tiles',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'source' }]),
    path: 'tiles[0].type',
  },
  {
    name: 'target in tiles',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'target' }]),
    path: 'tiles[0].type',
  },
  {
    name: 'rotation below range',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: -1 }]),
    path: 'tiles[0].rotation',
  },
  {
    name: 'rotation above range',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: 4 }]),
    path: 'tiles[0].rotation',
  },
  {
    name: 'non-integer rotation',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: 1.5 }]),
    path: 'tiles[0].rotation',
  },
  {
    name: 'string rotation',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: '1' }]),
    path: 'tiles[0].rotation',
  },
  {
    name: 'non-boolean locked',
    mutate: (raw) => (raw.tiles = [{ x: 1, y: 1, type: 'corner', locked: 'yes' }]),
    path: 'tiles[0].locked',
  },
];

describe('validateLevel — invalid fields', () => {
  it.each(invalidFieldCases)('rejects $name', ({ mutate, path }) => {
    const raw = rawLevel();
    mutate(raw);
    expectInvalid(raw, path);
  });

  it('uses the documented bounds constants', () => {
    expect(MIN_LEVEL_ID).toBe(1);
    expect(MAX_LEVEL_ID).toBe(100);
    expect(MIN_BOARD_SIZE).toBe(2);
    expect(MAX_BOARD_SIZE).toBe(12);
  });
});

describe('validateLevel — duplicate positions', () => {
  it('rejects a tile on the source cell', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 0, y: 1, type: 'empty' }];

    expectInvalid(raw, 'tiles[0]');
  });

  it('rejects a tile on a target cell', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 2, y: 1, type: 'straight', rotation: 1 }];

    expectInvalid(raw, 'tiles[0]');
  });

  it('rejects two tiles on the same cell', () => {
    const raw = rawLevel();
    raw.tiles = [
      { x: 1, y: 1, type: 'straight' },
      { x: 1, y: 1, type: 'corner' },
    ];

    expectInvalid(raw, 'tiles[1]');
  });

  it('rejects two targets on the same cell', () => {
    const raw = rawLevel();
    raw.targets = [
      { x: 2, y: 1, direction: 'W' },
      { x: 2, y: 1, direction: 'W' },
    ];

    expectInvalid(raw, 'targets[1]');
  });

  it('rejects a target on the source cell', () => {
    const raw = rawLevel();
    raw.targets = [{ x: 0, y: 1, direction: 'W' }];

    expectInvalid(raw, 'targets[0]');
  });
});

describe('validateLevel — terminal topology', () => {
  it('rejects a source whose open side points at the top wall', () => {
    const raw = rawLevel();
    raw.source = { x: 0, y: 0, direction: 'N' };

    expectInvalid(raw, 'source.direction');
  });

  it('rejects a source whose open side points at the left wall', () => {
    const raw = rawLevel();
    raw.source = { x: 0, y: 1, direction: 'W' };

    expectInvalid(raw, 'source.direction');
  });

  it('rejects a target whose open side points outside the board', () => {
    const raw = rawLevel();
    raw.targets = [{ x: 2, y: 1, direction: 'E' }];

    expectInvalid(raw, 'targets[0].direction');
  });

  it('rejects a target with no neighbors at all', () => {
    const raw = rawLevel();
    raw.targets = [{ x: 2, y: 0, direction: 'S' }];
    raw.tiles = [];
    // Direction S points into (2,1), which is empty here, so the wall check passes
    // but the neighbor-compatibility check must reject it.
    expectInvalid(raw, 'targets[0]');
  });

  it('rejects a target whose only neighbor is empty', () => {
    const raw = rawLevel();
    raw.tiles = [];

    expectInvalid(raw, 'targets[0]');
  });

  it('rejects a target whose only neighbor is an obstacle', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'obstacle' }];

    expectInvalid(raw, 'targets[0]');
  });

  it('rejects a locked tile that faces away from the target', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'straight', rotation: 0, locked: true }];

    expectInvalid(raw, 'targets[0]');
  });

  it('rejects a locked corner that cannot face the target', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: 3, locked: true }];

    expectInvalid(raw, 'targets[0]');
  });

  it('accepts an unlocked corner that can face the target', () => {
    const raw = rawLevel();
    raw.tiles = [{ x: 1, y: 1, type: 'corner', rotation: 3, locked: false }];

    expectValid(raw);
  });

  it('rejects an adjacent source whose open side faces away from the target', () => {
    const raw = rawLevel();
    raw.source = { x: 0, y: 1, direction: 'N' };
    raw.targets = [{ x: 1, y: 1, direction: 'W' }];
    raw.tiles = [];

    expectInvalid(raw, 'targets[0]');
  });

  it('reports every bad target, not just the first', () => {
    const raw = rawLevel();
    raw.targets = [
      { x: 2, y: 1, direction: 'E' },
      { x: 0, y: 0, direction: 'N' },
    ];

    const result = validateLevel(raw);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues.map((issue) => issue.path)).toEqual(
      expect.arrayContaining(['targets[0].direction', 'targets[1].direction']),
    );
  });
});

describe('levelToBoard', () => {
  it('builds a flat board, fills empty cells and locks the terminals', () => {
    const raw = rawLevel();
    raw.width = 3;
    raw.height = 2;
    raw.source = { x: 0, y: 0, direction: 'E' };
    raw.targets = [{ x: 2, y: 0, direction: 'W' }];
    raw.tiles = [
      { x: 1, y: 0, type: 'straight', rotation: 0, locked: false },
      { x: 1, y: 1, type: 'obstacle' },
    ];

    const board = levelToBoard(expectValid(raw));

    expect(board.width).toBe(3);
    expect(board.height).toBe(2);
    expect(board.cells).toEqual([
      { type: 'source', rotation: 1, locked: true },
      { type: 'straight', rotation: 0, locked: false },
      { type: 'target', rotation: 3, locked: true },
      { type: 'empty', rotation: 0, locked: false },
      { type: 'obstacle', rotation: 0, locked: false },
      { type: 'empty', rotation: 0, locked: false },
    ]);
    expect(computeSignal(board).allTargetsPowered).toBe(false);
  });

  it('encodes all four terminal directions as rotations', () => {
    expect(directionToRotation('N')).toBe(0);
    expect(directionToRotation('E')).toBe(1);
    expect(directionToRotation('S')).toBe(2);
    expect(directionToRotation('W')).toBe(3);

    for (const direction of ['N', 'E', 'S', 'W'] as const) {
      const raw = rawLevel();
      raw.width = 5;
      raw.height = 5;
      raw.source = { x: 2, y: 2, direction };
      raw.targets = [{ x: 4, y: 2, direction: 'W' }];
      raw.tiles = [{ x: 3, y: 2, type: 'straight', rotation: 0 }];
      const level = expectValid(raw);
      const board = levelToBoard(level);
      expect(board.cells[2 * 5 + 2]).toEqual({
        type: 'source',
        rotation: directionToRotation(direction),
        locked: true,
      });
    }
  });

  it('produces a board the engine can solve when source and target face each other', () => {
    const raw = rawLevel();
    raw.width = MIN_BOARD_SIZE;
    raw.height = MIN_BOARD_SIZE;
    raw.source = { x: 0, y: 0, direction: 'S' };
    raw.targets = [{ x: 0, y: 1, direction: 'N' }];
    raw.tiles = [];

    const board = levelToBoard(expectValid(raw));

    expect(computeSignal(board).allTargetsPowered).toBe(true);
  });
});

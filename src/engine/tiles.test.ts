import { describe, expect, it } from 'vitest';

import {
  createTile,
  DISTINCT_ROTATIONS,
  getConnections,
  isRotatable,
  opposite,
  rotateDirection,
} from '@/engine/tiles';
import {
  DIRECTIONS,
  ROTATIONS,
  TILE_TYPES,
  type Direction,
  type Rotation,
  type TileType,
} from '@/engine/types';

/** Expected open sides at rotations 0, 1, 2, 3 — written out by hand, not derived. */
const EXPECTED: Record<TileType, Direction[][]> = {
  straight: [
    ['N', 'S'],
    ['E', 'W'],
    ['N', 'S'],
    ['E', 'W'],
  ],
  corner: [
    ['N', 'E'],
    ['E', 'S'],
    ['S', 'W'],
    ['N', 'W'],
  ],
  tee: [
    ['N', 'E', 'W'],
    ['N', 'E', 'S'],
    ['E', 'S', 'W'],
    ['N', 'S', 'W'],
  ],
  cross: [
    ['N', 'E', 'S', 'W'],
    ['N', 'E', 'S', 'W'],
    ['N', 'E', 'S', 'W'],
    ['N', 'E', 'S', 'W'],
  ],
  source: [['N'], ['E'], ['S'], ['W']],
  target: [['N'], ['E'], ['S'], ['W']],
  empty: [[], [], [], []],
  obstacle: [[], [], [], []],
};

describe('getConnections', () => {
  it('covers every tile type at every rotation', () => {
    for (const type of TILE_TYPES) {
      for (const rotation of ROTATIONS) {
        const label = `${type} @ rotation ${rotation}`;
        expect(getConnections(createTile(type, rotation)), label).toEqual(EXPECTED[type][rotation]);
      }
    }
  });

  it('returns a fresh array that callers cannot corrupt for later calls', () => {
    const tile = createTile('corner', 0);
    const first = getConnections(tile);
    first.push('S');
    expect(getConnections(tile)).toEqual(['N', 'E']);
  });

  it('agrees with the documented base orientations at rotation 0', () => {
    expect(getConnections(createTile('straight', 0))).toEqual(['N', 'S']);
    expect(getConnections(createTile('corner', 0))).toEqual(['N', 'E']);
    expect(getConnections(createTile('tee', 0))).toEqual(['N', 'E', 'W']); // closed south
    expect(getConnections(createTile('cross', 0))).toEqual(['N', 'E', 'S', 'W']);
  });
});

describe('distinct rotation states', () => {
  it('has the documented number of visually different rotations', () => {
    for (const type of TILE_TYPES) {
      const signatures = new Set(
        ROTATIONS.map((rotation: Rotation) => getConnections(createTile(type, rotation)).join('|')),
      );
      expect(signatures.size, type).toBe(DISTINCT_ROTATIONS[type]);
    }
  });

  it('matches the plan: straight 2, corner 4, tee 4, cross 1', () => {
    expect(DISTINCT_ROTATIONS.straight).toBe(2);
    expect(DISTINCT_ROTATIONS.corner).toBe(4);
    expect(DISTINCT_ROTATIONS.tee).toBe(4);
    expect(DISTINCT_ROTATIONS.cross).toBe(1);
  });

  it('keeps source and target direction as four states', () => {
    expect(DISTINCT_ROTATIONS.source).toBe(4);
    expect(DISTINCT_ROTATIONS.target).toBe(4);
  });
});

describe('isRotatable', () => {
  it('allows only straight, corner and tee, and only when unlocked', () => {
    for (const type of TILE_TYPES) {
      const rotatable = type === 'straight' || type === 'corner' || type === 'tee';
      expect(isRotatable(createTile(type, 0, false)), `${type} unlocked`).toBe(rotatable);
      expect(isRotatable(createTile(type, 0, true)), `${type} locked`).toBe(false);
    }
  });
});

describe('direction helpers', () => {
  it('rotates clockwise and wraps around', () => {
    expect(rotateDirection('N', 1)).toBe('E');
    expect(rotateDirection('N', 2)).toBe('S');
    expect(rotateDirection('E', 3)).toBe('N');
    expect(rotateDirection('W', 1)).toBe('N');
    expect(rotateDirection('N', 4)).toBe('N');
    expect(rotateDirection('N', -1)).toBe('W');
  });

  it('opposite points back the other way', () => {
    expect(opposite('N')).toBe('S');
    expect(opposite('E')).toBe('W');
    expect(opposite('S')).toBe('N');
    expect(opposite('W')).toBe('E');
  });

  it('orders directions clockwise starting north', () => {
    expect(DIRECTIONS).toEqual(['N', 'E', 'S', 'W']);
  });
});

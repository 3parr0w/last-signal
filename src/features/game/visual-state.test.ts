import { describe, expect, it } from 'vitest';

import { computeSignal } from '@/engine/signal';
import { rotateTile } from '@/engine/rotation';
import { getLevel } from '@/levels/catalog';
import { levelToBoard } from '@/levels/levelSchema';
import { activePortMasks, formatDuration } from '@/features/game/visual-state';

describe('visual state helpers', () => {
  it('lights reciprocal edge bits after a solution powers the board', () => {
    const result = getLevel(1);
    if (!result?.ok) throw new Error('missing level 1');
    const board = rotateTile(levelToBoard(result.level), 2, 0);
    const signal = computeSignal(board);
    expect(signal.allTargetsPowered).toBe(true);

    const masks = activePortMasks(board, signal);
    expect(masks.length).toBe(board.cells.length);
    expect(masks.some((mask) => mask !== 0)).toBe(true);
    for (const edge of signal.edges) {
      const fx = edge.from % board.width;
      const fy = Math.floor(edge.from / board.width);
      const tx = edge.to % board.width;
      const ty = Math.floor(edge.to / board.width);
      const dx = tx - fx;
      const dy = ty - fy;
      const direction = dy === -1 ? 0 : dx === 1 ? 1 : dy === 1 ? 2 : 3;
      expect((masks[edge.from] ?? 0) & (1 << direction)).not.toBe(0);
      expect((masks[edge.to] ?? 0) & (1 << ((direction + 2) % 4))).not.toBe(0);
    }
  });

  it('formats elapsed seconds as mm:ss and switches to h:mm:ss after an hour', () => {
    expect(formatDuration(-4)).toBe('00:00');
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(5)).toBe('00:05');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3600)).toBe('1:00:00');
    expect(formatDuration(3661)).toBe('1:01:01');
  });
});

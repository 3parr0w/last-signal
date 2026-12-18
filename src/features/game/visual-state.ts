import { cellCoords } from '@/engine/board';
import type { SignalResult } from '@/engine/signal';
import type { Board } from '@/engine/types';

/**
 * Convert signal edges into a per-cell bitmask of active ports (N=0, E=1, S=2, W=3).
 * Only ports that carry power in both directions are lit; unmatched stubs stay dim.
 */
export function activePortMasks(board: Board, signal: SignalResult): readonly number[] {
  const masks = Array.from({ length: board.cells.length }, () => 0);
  for (const edge of signal.edges) {
    if (!signal.powered.has(edge.from) || !signal.powered.has(edge.to)) continue;
    const from = cellCoords(board, edge.from);
    const to = cellCoords(board, edge.to);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    let direction = -1;
    if (dy === -1 && dx === 0) direction = 0;
    else if (dy === 0 && dx === 1) direction = 1;
    else if (dy === 1 && dx === 0) direction = 2;
    else if (dy === 0 && dx === -1) direction = 3;
    if (direction < 0) continue;
    masks[edge.from] = (masks[edge.from] ?? 0) | (1 << direction);
    masks[edge.to] = (masks[edge.to] ?? 0) | (1 << ((direction + 2) % 4));
  }
  return masks;
}

export function formatDuration(totalSeconds: number): string {
  const secondsTotal = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(secondsTotal / 3600);
  const minutes = Math.floor((secondsTotal % 3600) / 60);
  const seconds = secondsTotal % 60;
  const paddedSeconds = String(seconds).padStart(2, '0');
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${paddedSeconds}`
    : `${String(minutes).padStart(2, '0')}:${paddedSeconds}`;
}

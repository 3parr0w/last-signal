import { cellCoords, cellIndexOf } from '@/engine/board';
import { getConnections, opposite } from '@/engine/tiles';
import type { Board, CellId, Direction } from '@/engine/types';

const DELTAS: Record<Direction, { readonly dx: number; readonly dy: number }> = {
  N: { dx: 0, dy: -1 },
  E: { dx: 1, dy: 0 },
  S: { dx: 0, dy: 1 },
  W: { dx: -1, dy: 0 },
};

/** One powered connection between two adjacent cells. `from < to` always. */
export interface SignalEdge {
  readonly from: CellId;
  readonly to: CellId;
}

export interface SignalResult {
  /** Cells reachable from a source, including the source itself. */
  readonly powered: ReadonlySet<CellId>;
  /** Every powered connection, unique and sorted by (from, to), for rendering (D-11). */
  readonly edges: readonly SignalEdge[];
  /**
   * One flag per `target` cell, in row-major board order (the order targets appear
   * in `board.cells`).
   */
  readonly targetsReached: readonly boolean[];
  /** True only when the board has at least one target and every target is powered. */
  readonly allTargetsPowered: boolean;
}

/**
 * Breadth-first traversal from every `source` cell.
 *
 * Two adjacent cells are linked only when each side has an open connection facing the
 * other. A visited set (`powered`) makes loops terminate; loop edges that close back
 * onto an already powered cell are still reported in `edges`, which is what the glow
 * renderer needs.
 *
 * `powered` is a `Set<CellId>` (numbers, D-11), not a set of "x,y" strings.
 */
export function computeSignal(board: Board): SignalResult {
  const sources: CellId[] = [];
  const targets: CellId[] = [];

  board.cells.forEach((tile, index) => {
    if (tile.type === 'source') sources.push(index);
    else if (tile.type === 'target') targets.push(index);
  });

  const powered = new Set<CellId>(sources);
  const queue: CellId[] = [...sources];
  const edgesByKey = new Map<string, SignalEdge>();

  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    if (current === undefined) continue;

    const tile = board.cells[current];
    if (!tile) continue;

    const { x, y } = cellCoords(board, current);

    for (const direction of getConnections(tile)) {
      const delta = DELTAS[direction];
      const nx = x + delta.dx;
      const ny = y + delta.dy;
      if (nx < 0 || ny < 0 || nx >= board.width || ny >= board.height) continue;

      const neighborIndex = cellIndexOf(board, nx, ny);
      const neighbor = board.cells[neighborIndex];
      if (!neighbor) continue;

      // The link needs both sides to face each other.
      if (!getConnections(neighbor).includes(opposite(direction))) continue;

      const from = Math.min(current, neighborIndex);
      const to = Math.max(current, neighborIndex);
      const key = `${from}:${to}`;
      if (!edgesByKey.has(key)) {
        edgesByKey.set(key, { from, to });
      }

      if (!powered.has(neighborIndex)) {
        powered.add(neighborIndex);
        queue.push(neighborIndex);
      }
    }
  }

  const edges = [...edgesByKey.values()].sort((a, b) => a.from - b.from || a.to - b.to);
  const targetsReached = targets.map((id) => powered.has(id));
  const allTargetsPowered = targets.length > 0 && targetsReached.every(Boolean);

  return { powered, edges, targetsReached, allTargetsPowered };
}

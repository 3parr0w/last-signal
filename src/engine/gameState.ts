import { rotateTile } from '@/engine/rotation';
import type { Board } from '@/engine/types';

/**
 * Pure, immutable game state. The Zustand store (T3.2) is a thin wrapper around
 * these functions so the rules stay unit-testable without React Native.
 */
export interface GameState {
  /** Current board, including all rotations made so far. */
  readonly board: Board;
  /** Board as loaded, used by `reset`. */
  readonly initialBoard: Board;
  /** One tap on a rotatable tile = one move (D-13). */
  readonly moves: number;
  /** Previous boards, oldest first. `history.length === moves` always holds. */
  readonly history: readonly Board[];
}

export function createGameState(board: Board): GameState {
  return { board, initialBoard: board, moves: 0, history: [] };
}

/**
 * Rotate the tile at (x, y) clockwise. A tap that cannot rotate anything — locked
 * tile, `cross`, `source`, `target`, `empty`, `obstacle`, or an out-of-bounds cell —
 * returns the same state instance and does not count as a move.
 */
export function applyTap(state: GameState, x: number, y: number): GameState {
  const nextBoard = rotateTile(state.board, x, y);
  if (nextBoard === state.board) return state;

  return {
    board: nextBoard,
    initialBoard: state.initialBoard,
    moves: state.moves + 1,
    history: [...state.history, state.board],
  };
}

/** Restore the previous board and take one move back. No-op on an empty history. */
export function undo(state: GameState): GameState {
  const previous = state.history[state.history.length - 1];
  if (previous === undefined) return state;

  return {
    board: previous,
    initialBoard: state.initialBoard,
    moves: Math.max(0, state.moves - 1),
    history: state.history.slice(0, -1),
  };
}

/** Back to the initial board, moves reset to 0, undo history cleared (D-13). */
export function reset(state: GameState): GameState {
  return {
    board: state.initialBoard,
    initialBoard: state.initialBoard,
    moves: 0,
    history: [],
  };
}

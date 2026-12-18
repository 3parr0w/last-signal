import { create } from 'zustand';

import {
  applyTap,
  createGameState,
  reset as resetGame,
  undo as undoGame,
  type GameState,
} from '@/engine/gameState';
import { calculateStars, type Stars } from '@/engine/scoring';
import { computeSignal } from '@/engine/signal';
import { getLevel } from '@/levels/catalog';
import { levelToBoard, type LevelDefinition } from '@/levels/levelSchema';

export type GameStatus = 'idle' | 'playing' | 'won';

interface GameStoreState {
  readonly levelId: number | null;
  readonly level: LevelDefinition | null;
  readonly game: GameState | null;
  /**
   * Unwrapped clockwise quarter-turn count per board cell. The engine rotation wraps
   * modulo 4, but the tile animation must keep moving forward (P1-3), so turns are
   * tracked separately and restored on undo/reset.
   */
  readonly turns: readonly number[];
  readonly turnHistory: readonly (readonly number[])[];
  readonly status: GameStatus;
  readonly elapsedSeconds: number;
  readonly stars: Stars | null;
  startLevel(levelId: number): boolean;
  tapTile(x: number, y: number): boolean;
  undo(): boolean;
  reset(): boolean;
  tick(): void;
}

/**
 * T3.2 session store: a thin Zustand wrapper around the pure engine state machine.
 * No native module (sound/haptics/storage) is imported here, so the whole flow can be
 * tested in Node; screens own the side effects.
 */
export const useGameStore = create<GameStoreState>((set, get) => ({
  levelId: null,
  level: null,
  game: null,
  turns: [],
  turnHistory: [],
  status: 'idle',
  elapsedSeconds: 0,
  stars: null,

  startLevel: (levelId) => {
    const result = getLevel(levelId);
    if (result === undefined || !result.ok) {
      set({
        levelId,
        level: null,
        game: null,
        turns: [],
        turnHistory: [],
        status: 'idle',
        elapsedSeconds: 0,
        stars: null,
      });
      return false;
    }

    const board = levelToBoard(result.level);
    set({
      levelId,
      level: result.level,
      game: createGameState(board),
      turns: Array.from({ length: board.cells.length }, () => 0),
      turnHistory: [],
      status: 'playing',
      elapsedSeconds: 0,
      stars: null,
    });
    return true;
  },

  tapTile: (x, y) => {
    const current = get();
    if (current.status !== 'playing' || current.game === null || current.level === null) {
      return false;
    }
    const next = applyTap(current.game, x, y);
    if (next === current.game) return false;

    const cellIndex = y * next.board.width + x;
    const nextTurns = current.turns.slice();
    nextTurns[cellIndex] = (nextTurns[cellIndex] ?? 0) + 1;
    const solved = computeSignal(next.board).allTargetsPowered;
    set({
      game: next,
      turns: nextTurns,
      turnHistory: [...current.turnHistory, current.turns],
      status: solved ? 'won' : 'playing',
      stars: solved
        ? calculateStars(next.moves, current.level.recommendedMoves, current.level.optimalMoves)
        : null,
    });
    return true;
  },

  undo: () => {
    const current = get();
    if (current.status !== 'playing' || current.game === null) return false;
    const next = undoGame(current.game);
    if (next === current.game) return false;
    const previousTurns = current.turnHistory[current.turnHistory.length - 1] ?? current.turns;
    set({
      game: next,
      turns: previousTurns,
      turnHistory: current.turnHistory.slice(0, -1),
    });
    return true;
  },

  reset: () => {
    const current = get();
    if (current.game === null || current.level === null) return false;
    const next = resetGame(current.game);
    set({
      game: next,
      turns: Array.from({ length: next.board.cells.length }, () => 0),
      turnHistory: [],
      status: 'playing',
      elapsedSeconds: 0,
      stars: null,
    });
    return true;
  },

  tick: () => {
    if (get().status === 'playing') {
      set((state) => ({ elapsedSeconds: state.elapsedSeconds + 1 }));
    }
  },
}));

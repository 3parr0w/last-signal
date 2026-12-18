import { beforeEach, describe, expect, it } from 'vitest';

import { computeSignal } from '@/engine/signal';
import { getLevel } from '@/levels/catalog';
import type { LevelDefinition } from '@/levels/levelSchema';
import { useGameStore } from '@/store/game-store';
import { solveLevel } from '@tools/solver';

function level(id: number): LevelDefinition {
  const result = getLevel(id);
  if (result === undefined || !result.ok) throw new Error(`missing level ${id}`);
  return result.level;
}

function solution(id: number): readonly { x: number; y: number }[] {
  const result = solveLevel(level(id));
  if (result.status !== 'optimal') throw new Error(`no optimum for level ${id}`);
  return result.taps;
}

beforeEach(() => {
  useGameStore.getState().startLevel(1);
});

describe('Zustand game session store', () => {
  it('starts a generated level from its initial board with zero moves/turns/time', () => {
    const state = useGameStore.getState();
    expect(state.levelId).toBe(1);
    expect(state.level).toEqual(level(1));
    expect(state.game?.moves).toBe(0);
    expect(state.game?.board).toBe(state.game?.initialBoard);
    expect(state.turns).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(state.turnHistory).toEqual([]);
    expect(state.status).toBe('playing');
    expect(state.elapsedSeconds).toBe(0);
    expect(state.stars).toBeNull();
    expect(computeSignal(state.game!.board).allTargetsPowered).toBe(false);
  });

  it('ignores fixed/out-of-bounds taps and applies a real tap + solution win', () => {
    const store = useGameStore.getState();
    const before = store.game!;
    expect(store.tapTile(1, 1)).toBe(false); // the source tile is fixed
    expect(store.tapTile(-1, 0)).toBe(false);
    expect(useGameStore.getState().game).toBe(before);
    expect(useGameStore.getState().game?.moves).toBe(0);

    const [tap] = solution(1);
    expect(tap).toBeDefined();
    expect(store.tapTile(tap!.x, tap!.y)).toBe(true);
    const won = useGameStore.getState();
    expect(won.status).toBe('won');
    expect(won.stars).toBe(3);
    expect(won.game?.moves).toBe(1);
    expect(won.turns[tap!.y * level(1).width + tap!.x]).toBe(1);
    expect(computeSignal(won.game!.board).allTargetsPowered).toBe(true);

    const gameAfterWin = won.game;
    expect(won.tapTile(tap!.x, tap!.y)).toBe(false);
    won.tick();
    expect(useGameStore.getState().elapsedSeconds).toBe(0);
    expect(useGameStore.getState().game).toBe(gameAfterWin);
  });

  it('undoes board and unwrapped turns, then reset clears history and timer', () => {
    const taps = solution(2);
    const first = taps[0]!;
    const second = taps[1]!;
    useGameStore.getState().startLevel(2);
    useGameStore.getState().tick();
    useGameStore.getState().tick();
    expect(useGameStore.getState().elapsedSeconds).toBe(2);

    expect(useGameStore.getState().tapTile(first.x, first.y)).toBe(true);
    let state = useGameStore.getState();
    const index = first.y * level(2).width + first.x;
    expect(state.game?.moves).toBe(1);
    expect(state.turns[index]).toBe(1);
    expect(state.turnHistory).toHaveLength(1);
    expect(state.status).toBe('playing');

    expect(state.undo()).toBe(true);
    state = useGameStore.getState();
    expect(state.game?.moves).toBe(0);
    expect(state.turns[index]).toBe(0);
    expect(state.turnHistory).toHaveLength(0);
    expect(state.game?.board).toEqual(state.game?.initialBoard);
    expect(state.undo()).toBe(false);

    expect(state.tapTile(first.x, first.y)).toBe(true);
    expect(state.tapTile(second.x, second.y)).toBe(true);
    expect(useGameStore.getState().status).toBe('won');
    expect(useGameStore.getState().stars).toBe(3);
    expect(useGameStore.getState().reset()).toBe(true);
    state = useGameStore.getState();
    expect(state.status).toBe('playing');
    expect(state.game?.moves).toBe(0);
    expect(state.elapsedSeconds).toBe(0);
    expect(state.turns.every((value) => value === 0)).toBe(true);
    expect(state.turnHistory).toEqual([]);
    expect(state.stars).toBeNull();
  });

  it('keeps the unwrapped tap count across a 3 -> 0 visual wrap', () => {
    useGameStore.getState().startLevel(55);
    const firstTap = solution(55)[0]!;
    expect(firstTap.x).toBe(0);
    expect(firstTap.y).toBe(1);

    for (let count = 0; count < 3; count += 1) {
      expect(useGameStore.getState().tapTile(firstTap.x, firstTap.y)).toBe(true);
    }
    const state = useGameStore.getState();
    const index = firstTap.y * level(55).width + firstTap.x;
    expect(state.status).toBe('playing');
    expect(state.turns[index]).toBe(3);
    expect(state.game?.board.cells[index]?.rotation).toBe(0);
    expect(level(55).tiles.find((tile) => tile.x === 0 && tile.y === 1)?.rotation).toBe(1);
  });

  it('reports invalid ids as idle without crashing', () => {
    const ok = useGameStore.getState().startLevel(999);
    expect(ok).toBe(false);
    const state = useGameStore.getState();
    expect(state.status).toBe('idle');
    expect(state.level).toBeNull();
    expect(state.game).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';

import { boardFrom } from '@/engine/__tests__/helpers';
import { applyTap, createGameState, reset, undo } from '@/engine/gameState';
import { getConnections } from '@/engine/tiles';
import type { Board } from '@/engine/types';

function baseBoard(): Board {
  return boardFrom(3, 2, {
    '0,0': { type: 'corner', rotation: 0 },
    '1,0': { type: 'straight', rotation: 0 },
    '2,0': { type: 'tee', rotation: 0 },
    '0,1': { type: 'straight', rotation: 0, locked: true },
    '1,1': { type: 'cross' },
  });
}

describe('createGameState', () => {
  it('starts with zero moves, no history, and the board as initial board', () => {
    const board = baseBoard();
    const state = createGameState(board);
    expect(state.board).toBe(board);
    expect(state.initialBoard).toBe(board);
    expect(state.moves).toBe(0);
    expect(state.history).toEqual([]);
  });
});

describe('applyTap', () => {
  it('counts one move per successful rotation and stores the previous board', () => {
    const state = createGameState(baseBoard());
    const next = applyTap(state, 0, 0);

    expect(next).not.toBe(state);
    expect(next.moves).toBe(1);
    expect(next.history).toEqual([state.board]);
    expect(next.board).not.toBe(state.board);
    expect(getConnections(next.board.cells[0]!)).toEqual(['E', 'S']);
    // input state is untouched
    expect(state.moves).toBe(0);
    expect(getConnections(state.board.cells[0]!)).toEqual(['N', 'E']);
  });

  it('keeps history.length equal to moves after several taps', () => {
    let state = createGameState(baseBoard());
    state = applyTap(state, 0, 0);
    state = applyTap(state, 1, 0);
    state = applyTap(state, 2, 0);
    expect(state.moves).toBe(3);
    expect(state.history).toHaveLength(3);
  });

  it('ignores taps that cannot rotate anything and does not count them as moves', () => {
    const state = createGameState(baseBoard());
    const ignored: [number, number][] = [
      [0, 1], // locked straight
      [1, 1], // cross
      [2, 1], // empty
      [-1, 0],
      [3, 0],
      [0, 2],
    ];
    for (const [x, y] of ignored) {
      expect(applyTap(state, x, y), `(${x},${y})`).toBe(state);
    }
    expect(state.moves).toBe(0);
    expect(state.history).toEqual([]);
  });

  it('ignores source, target and obstacle tiles', () => {
    const board = boardFrom(2, 2, {
      '0,0': { type: 'source', rotation: 1 },
      '1,0': { type: 'target', rotation: 3 },
      '0,1': { type: 'obstacle' },
      '1,1': { type: 'corner', rotation: 0 },
    });
    const state = createGameState(board);
    expect(applyTap(state, 0, 0)).toBe(state);
    expect(applyTap(state, 1, 0)).toBe(state);
    expect(applyTap(state, 0, 1)).toBe(state);
    expect(applyTap(state, 1, 1).moves).toBe(1);
  });
});

describe('undo', () => {
  it('restores the previous board and decrements the move counter', () => {
    const initial = createGameState(baseBoard());
    const afterOne = applyTap(initial, 0, 0);
    const afterTwo = applyTap(afterOne, 1, 0);

    const backToFirst = undo(afterTwo);
    expect(backToFirst.moves).toBe(1);
    expect(backToFirst.board).toBe(afterOne.board);
    expect(backToFirst.history).toEqual([initial.board]);

    const backToInitial = undo(backToFirst);
    expect(backToInitial.moves).toBe(0);
    expect(backToInitial.board).toBe(initial.board);
    expect(backToInitial.history).toEqual([]);
  });

  it('is a no-op when there is nothing to undo', () => {
    const state = createGameState(baseBoard());
    expect(undo(state)).toBe(state);
  });

  it('drops newer history when a new tap follows an undo', () => {
    let state = createGameState(baseBoard());
    state = applyTap(state, 0, 0); // board A
    const boardAfterFirstTap = state.board;
    state = applyTap(state, 1, 0); // board B
    state = undo(state); // back to A
    expect(state.board).toBe(boardAfterFirstTap);
    state = applyTap(state, 2, 0); // a different second tap
    expect(state.moves).toBe(2);
    expect(state.history).toHaveLength(2);

    const afterUndo = undo(state);
    expect(afterUndo.moves).toBe(1);
    expect(afterUndo.board).toBe(boardAfterFirstTap);
  });
});

describe('reset', () => {
  it('restores the initial board, resets moves to 0 and clears history', () => {
    let state = createGameState(baseBoard());
    state = applyTap(state, 0, 0);
    state = applyTap(state, 1, 0);

    const fresh = reset(state);
    expect(fresh.board).toEqual(state.initialBoard);
    expect(fresh.board).toBe(state.initialBoard);
    expect(fresh.moves).toBe(0);
    expect(fresh.history).toEqual([]);
  });

  it('keeps reset irreversible: undo after reset is a no-op', () => {
    let state = createGameState(baseBoard());
    state = applyTap(state, 0, 0);
    const fresh = reset(state);
    expect(undo(fresh)).toBe(fresh);
  });

  it('a straight tile returns to the same picture after four taps but still costs four moves', () => {
    let state = createGameState(
      boardFrom(1, 1, {
        '0,0': { type: 'straight', rotation: 0 },
      }),
    );
    for (let i = 0; i < 4; i += 1) {
      state = applyTap(state, 0, 0);
    }
    expect(state.moves).toBe(4);
    expect(state.history).toHaveLength(4);
    expect(getConnections(state.board.cells[0]!)).toEqual(['N', 'S']);
  });
});

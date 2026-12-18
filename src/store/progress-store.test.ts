import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createEmptyProgress, getLevelProgress, mergeLevelCompletion } from '@/store/progress';
import { useProgressStore } from '@/store/progress-store';

const storage = vi.hoisted(() => ({
  loadProgress: vi.fn(),
  saveProgress: vi.fn(),
}));

vi.mock('@/services/progress-storage', () => ({
  loadProgress: storage.loadProgress,
  saveProgress: storage.saveProgress,
}));

beforeEach(() => {
  storage.loadProgress.mockReset();
  storage.saveProgress.mockReset();
  useProgressStore.setState({
    data: createEmptyProgress(),
    hydrated: false,
    hydrating: false,
    loadError: null,
    saveError: null,
  });
});

describe('AsyncStorage-backed progress store', () => {
  it('hydrates saved progress once and exposes it', async () => {
    const saved = mergeLevelCompletion(createEmptyProgress(), {
      levelId: 1,
      moves: 1,
      stars: 3,
      timeSeconds: 3,
    });
    storage.loadProgress.mockResolvedValue(saved);

    const first = useProgressStore.getState().hydrate();
    const second = useProgressStore.getState().hydrate();
    expect(storage.loadProgress).toHaveBeenCalledTimes(1);
    await Promise.all([first, second]);

    const state = useProgressStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.hydrating).toBe(false);
    expect(state.loadError).toBeNull();
    expect(state.data).toEqual(saved);
    await state.hydrate();
    expect(storage.loadProgress).toHaveBeenCalledTimes(1);
  });

  it('keeps the app usable with fresh progress when loading fails', async () => {
    storage.loadProgress.mockRejectedValue(new Error('disk unavailable'));
    await useProgressStore.getState().hydrate();
    const state = useProgressStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.loadError).toMatch(/could not be loaded/);
    expect(state.data).toEqual(createEmptyProgress());
  });

  it('saves completion before marking the data and reports a storage failure', async () => {
    storage.loadProgress.mockResolvedValue(createEmptyProgress());
    storage.saveProgress.mockResolvedValue(undefined);
    const completion = { levelId: 2, moves: 4, stars: 2 as const, timeSeconds: 9 };
    const saved = await useProgressStore.getState().recordCompletion(completion);
    expect(saved).toBe(true);
    expect(storage.loadProgress).toHaveBeenCalledTimes(1);
    expect(storage.saveProgress).toHaveBeenCalledTimes(1);
    expect(getLevelProgress(useProgressStore.getState().data, 2)).toEqual({
      stars: 2,
      bestMoves: 4,
      bestTimeSeconds: 9,
    });
    expect(useProgressStore.getState().saveError).toBeNull();

    storage.saveProgress.mockRejectedValue(new Error('quota'));
    const nextSaved = await useProgressStore.getState().recordCompletion({
      levelId: 3,
      moves: 2,
      stars: 3,
      timeSeconds: 5,
    });
    expect(nextSaved).toBe(false);
    expect(useProgressStore.getState().saveError).toMatch(/could not be saved/);
    // In-memory result survives this session even when persistence failed.
    expect(getLevelProgress(useProgressStore.getState().data, 3)?.stars).toBe(3);
  });
});

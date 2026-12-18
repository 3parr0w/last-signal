import { create } from 'zustand';

import { loadProgress, saveProgress } from '@/services/progress-storage';
import {
  createEmptyProgress,
  mergeLevelCompletion,
  type LevelCompletion,
  type ProgressData,
} from '@/store/progress';

interface ProgressStoreState {
  readonly data: ProgressData;
  readonly hydrated: boolean;
  readonly hydrating: boolean;
  readonly loadError: string | null;
  readonly saveError: string | null;
  hydrate(): Promise<void>;
  /** Try to persist; expose the merged in-memory progress either way. False on storage error. */
  recordCompletion(completion: LevelCompletion): Promise<boolean>;
}

let hydrationInFlight: Promise<void> | null = null;

/**
 * AsyncStorage-backed progress. The pure data shape lives in `progress.ts`; this store
 * is the only UI-facing owner of persistence. Completion is saved before the win overlay
 * is animated (review P1-20).
 */
export const useProgressStore = create<ProgressStoreState>((set, get) => ({
  data: createEmptyProgress(),
  hydrated: false,
  hydrating: false,
  loadError: null,
  saveError: null,

  hydrate: () => {
    if (get().hydrated) return Promise.resolve();
    if (hydrationInFlight !== null) return hydrationInFlight;
    set({ hydrating: true });
    hydrationInFlight = (async () => {
      try {
        const data = await loadProgress();
        set({ data, hydrated: true, hydrating: false, loadError: null });
      } catch {
        set({
          hydrated: true,
          hydrating: false,
          loadError: 'Saved progress could not be loaded. A fresh run starts here.',
        });
      } finally {
        hydrationInFlight = null;
      }
    })();
    return hydrationInFlight;
  },

  recordCompletion: async (completion) => {
    if (!get().hydrated) await get().hydrate();
    const next = mergeLevelCompletion(get().data, completion);
    try {
      await saveProgress(next);
      set({ data: next, saveError: null });
      return true;
    } catch {
      // Keep the result visible for this session even if persistence failed, and let
      // the completion overlay tell the player that it was not saved.
      set({
        data: next,
        saveError: 'Progress could not be saved on this device.',
      });
      return false;
    }
  },
}));

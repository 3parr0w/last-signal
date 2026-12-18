import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseProgress, serializeProgress, type ProgressData } from '@/store/progress';

export const PROGRESS_STORAGE_KEY = 'last-signal/progress/v1';

export async function loadProgress(): Promise<ProgressData> {
  const raw = await AsyncStorage.getItem(PROGRESS_STORAGE_KEY);
  return parseProgress(raw);
}

export async function saveProgress(progress: ProgressData): Promise<void> {
  await AsyncStorage.setItem(PROGRESS_STORAGE_KEY, serializeProgress(progress));
}

/**
 * Simple localStorage persistence for stage best times.
 * Swap with `@react-native-async-storage/async-storage` in Expo.
 */

const STORAGE_KEY = 'wooden_labyrinth_best_times_v1';

export type BestTimesMap = Record<number, number>;

export function loadBestTimes(): BestTimesMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return {};
    const result: BestTimesMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      const stageId = Number(key);
      if (Number.isFinite(stageId) && typeof value === 'number' && value > 0) {
        result[stageId] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function saveBestTime(stageId: number, timeMs: number): BestTimesMap {
  const current = loadBestTimes();
  const prev = current[stageId];
  if (prev === undefined || timeMs < prev) {
    const updated: BestTimesMap = { ...current, [stageId]: Math.round(timeMs) };
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {
        // Ignore quota / privacy mode failures
      }
    }
    return updated;
  }
  return current;
}

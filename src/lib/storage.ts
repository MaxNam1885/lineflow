import type { AppData } from "../types";
import { isAppDataShape, withDefaults } from "./appDataShape";
import { createSampleData } from "./sampleData";
export const STORAGE_KEY = "lineflow-data-v1";
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export function loadData(storage: StorageLike, today: string) {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) {
    const data = createSampleData(today);
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { data, recovered: false };
  }
  try {
    const data: unknown = JSON.parse(raw);
    if (!isAppDataShape(data)) throw new Error("invalid");
    return { data: withDefaults(data), recovered: false };
  } catch {
    const data = createSampleData(today);
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { data, recovered: true };
  }
}
export function saveData(storage: StorageLike, data: AppData) {
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}

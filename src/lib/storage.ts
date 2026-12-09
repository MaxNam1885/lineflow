import type { AppData } from "../types";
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
    const data = JSON.parse(raw) as AppData;
    if (
      !Array.isArray(data.customers) ||
      !Array.isArray(data.quotes) ||
      !Array.isArray(data.circuits)
    )
      throw new Error("invalid");
    return {
      data: {
        ...data,
        settlementReviews: data.settlementReviews ?? [],
        techRequests: data.techRequests ?? [],
      },
      recovered: false,
    };
  } catch {
    const data = createSampleData(today);
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
    return { data, recovered: true };
  }
}
export function saveData(storage: StorageLike, data: AppData) {
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}
